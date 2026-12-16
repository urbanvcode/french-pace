// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Check,
  X,
  Plus,
  Pencil,
  Trash2,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Clock3,
  Sparkles,
  PenLine,
  Dumbbell,
  Copy,
  Volume2,
  Layers,
  Info,
  Network,
  FolderPlus,
  RefreshCw,
  Languages,
} from "lucide-react";
import s from "./preview.module.css";

function Action({
  label,
  onClick,
  children,
  pressed,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={`app-tooltip-trigger ${s.icon}`}
      aria-label={label}
      data-tooltip={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
const relationGroups = [
  {
    title: "Sens proches",
    subtitle: "Choisir selon l’intention",
    items: [
      {
        word: "escorter",
        en: "to escort",
        note: "Évoque souvent la protection, la sécurité ou une présence officielle.",
      },
      {
        word: "aller avec",
        en: "to go with",
        note: "Expression plus générale, centrée sur le déplacement.",
      },
      {
        word: "soutenir",
        en: "to support",
        note: "Proche lorsque accompagner signifie aider une personne dans son parcours.",
      },
    ],
  },
  {
    title: "Sens opposés",
    subtitle: "Des oppositions selon le contexte",
    items: [
      {
        word: "laisser seul",
        en: "to leave alone",
        note: "S’oppose à accompagner dans le sens de rester auprès de quelqu’un. Ce n’est pas un antonyme universel.",
      },
    ],
  },
  {
    title: "Combinaisons",
    subtitle: "Des associations naturelles",
    items: [
      {
        word: "accompagner un ami",
        en: "to accompany a friend",
        note: "Accompagner + complément d’objet direct.",
      },
      {
        word: "accompagner au piano",
        en: "to accompany on the piano",
        note: "Soutenir musicalement un chanteur ou un instrumentiste.",
      },
    ],
  },
  {
    title: "Expressions & famille",
    subtitle: "Des liens à explorer",
    items: [
      {
        word: "se faire accompagner",
        en: "to have someone come along",
        note: "Faire appel à quelqu’un pour venir avec soi.",
      },
      {
        word: "accompagnement",
        en: "accompaniment / support",
        note: "Nom masculin : présence, soutien ou élément servi avec un plat.",
      },
      {
        word: "accompagnatrice",
        en: "female companion / accompanist",
        note: "Nom féminin. Le masculin est accompagnateur.",
      },
    ],
  },
];
export function RelationsPreview({
  onInspect,
}: {
  onInspect: (word: string) => void;
}) {
  const [category, setCategory] = useState(0);
  const [detail, setDetail] = useState<string | null>(null);
  const icons = [Network, ArrowRight, Layers, BookOpen];
  return (
    <div className={s.relationBrowser}>
      <div className={s.sectionIntro}>
        <div>
          <span className={s.eyebrow}>Réseau lexical</span>
          <h2>Les liens qui donnent du sens.</h2>
        </div>
        <div className={s.miniRail}>
          {icons.map((Icon, i) => (
            <Action
              key={i}
              label={relationGroups[i].title}
              pressed={category === i}
              onClick={() => {
                setCategory(i);
                setDetail(null);
              }}
            >
              <Icon />
            </Action>
          ))}
        </div>
      </div>
      <div className={s.relationLayout}>
        <div className={s.relationIndex}>
          {relationGroups.map((g, i) => (
            <div key={g.title} data-selected={category === i}>
              <span>{g.title}</span>
              <Action
                label={`Explorer ${g.title.toLowerCase()}`}
                pressed={category === i}
                onClick={() => {
                  setCategory(i);
                  setDetail(null);
                }}
              >
                <ArrowRight />
              </Action>
            </div>
          ))}
        </div>
        <div key={category} className={s.contentEnter}>
          <p className={s.eyebrow}>{relationGroups[category].title}</p>
          <p className={s.muted}>{relationGroups[category].subtitle}</p>
          {relationGroups[category].items.map((item) => (
            <div className={s.relationItem} key={item.word}>
              <div>
                <strong>{item.word}</strong>
                <span>{item.en}</span>
              </div>
              <Action
                label={`Nuance : ${item.word}`}
                pressed={detail === item.word}
                onClick={() =>
                  setDetail(detail === item.word ? null : item.word)
                }
              >
                <Info />
              </Action>
              <Action
                label={`Explorer ${item.word}`}
                onClick={() => onInspect(item.word)}
              >
                <ArrowUpRight />
              </Action>
              {detail === item.word && <p className={s.nuance}>{item.note}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const paradigms: Record<string, string[][]> = {
  Indicatif: [
    [
      "accompagne",
      "accompagnes",
      "accompagne",
      "accompagnons",
      "accompagnez",
      "accompagnent",
    ],
    [
      "ai accompagné",
      "as accompagné",
      "a accompagné",
      "avons accompagné",
      "avez accompagné",
      "ont accompagné",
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
  ],
  Subjonctif: [
    [
      "accompagne",
      "accompagnes",
      "accompagne",
      "accompagnions",
      "accompagniez",
      "accompagnent",
    ],
  ],
  Conditionnel: [
    [
      "accompagnerais",
      "accompagnerais",
      "accompagnerait",
      "accompagnerions",
      "accompagneriez",
      "accompagneraient",
    ],
  ],
  Impératif: [["accompagne", "accompagnons", "accompagnez"]],
  "Autres formes": [
    [
      "accompagner",
      "accompagnant",
      "accompagné",
      "accompagnée",
      "accompagnés",
      "accompagnées",
    ],
  ],
};
export function FormsPreview({
  onInspect,
}: {
  onInspect: (word: string) => void;
}) {
  const [mood, setMood] = useState("Indicatif");
  const [source, setSource] = useState(false);
  const moodIcons = [BookOpen, Sparkles, Clock3, ArrowRight, Layers];
  const tenseNames =
    mood === "Indicatif"
      ? ["Présent", "Passé composé", "Imparfait", "Futur simple"]
      : mood === "Autres formes"
        ? ["Infinitif & participes"]
        : ["Présent"];
  return (
    <>
      <div className={s.sectionIntro}>
        <div>
          <span className={s.eyebrow}>Conjugaison</span>
          <h2>{mood}</h2>
        </div>
        <div className={s.miniRail}>
          {Object.keys(paradigms).map((name, i) => {
            const Icon = moodIcons[i];
            return (
              <div key={name} className={s.moodChoice}>
                <Action
                  label={`Mode ${name}`}
                  pressed={mood === name}
                  onClick={() => setMood(name)}
                >
                  <Icon />
                </Action>
                <span>{name}</span>
              </div>
            );
          })}
          <Action
            label="Source des formes"
            pressed={source}
            onClick={() => setSource(!source)}
          >
            <Info />
          </Action>
        </div>
      </div>
      {source && (
        <p className={s.sourceNote}>
          Formes d’exemple dans cet aperçu. La fiche réelle conserve le lexique
          LEFFF, l’auxiliaire et la provenance des temps composés.
        </p>
      )}
      <div key={mood} className={`${s.conjugationGrid} ${s.contentEnter}`}>
        {paradigms[mood].map((values, tense) => (
          <section className={s.tenseSheet} key={tense}>
            <header>
              <h3>{tenseNames[tense]}</h3>
              <small>
                {mood === "Indicatif" && tense === 1
                  ? "avoir + accompagné"
                  : "accompagner"}
              </small>
            </header>
            {values.map((value, j) => (
              <div className={s.sheetRow} key={j}>
                <span>
                  {mood === "Impératif"
                    ? ["tu", "nous", "vous"][j]
                    : mood === "Autres formes"
                      ? [
                          "infinitif",
                          "part. présent",
                          "masc. sing.",
                          "fém. sing.",
                          "masc. plur.",
                          "fém. plur.",
                        ][j]
                      : [
                          "je",
                          "tu",
                          "il / elle",
                          "nous",
                          "vous",
                          "ils / elles",
                        ][j]}
                </span>
                <strong>{value}</strong>
                <Action
                  label={`Explorer la forme ${value}`}
                  onClick={() => onInspect(value)}
                >
                  <ArrowUpRight />
                </Action>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

export function ListsPopover() {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const reposition = (event: Event) => {
      const surface = panel.current;
      if (
        !surface?.matches(":popover-open") ||
        !trigger.current ||
        surface.contains(event.target as Node)
      )
        return;
      const anchor = trigger.current.getBoundingClientRect();
      const bounds = surface.getBoundingClientRect();
      surface.style.left = `${Math.max(12, Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - 12))}px`;
      surface.style.top = `${Math.max(12, Math.min(anchor.bottom + 10, window.innerHeight - bounds.height - 12))}px`;
    };
    window.addEventListener("resize", reposition);
    document.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      document.removeEventListener("scroll", reposition, true);
    };
  }, []);
  function toggle() {
    const element = panel.current;
    if (!element || !trigger.current) return;
    if (element.matches(":popover-open")) {
      element.hidePopover();
      return;
    }
    const anchor = trigger.current.getBoundingClientRect();
    element.showPopover();
    const bounds = element.getBoundingClientRect();
    element.style.left = `${Math.max(12, Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - 12))}px`;
    element.style.top = `${Math.max(12, Math.min(anchor.bottom + 10, window.innerHeight - bounds.height - 12))}px`;
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`app-tooltip-trigger ${s.icon}`}
        data-tooltip="Gérer les listes"
        aria-label="Gérer les listes"
        aria-expanded={open}
        aria-controls="word-preview-lists"
        onClick={toggle}
      >
        <FolderPlus />
      </button>
      <div
        id="word-preview-lists"
        ref={panel}
        popover="auto"
        className={s.listsPopover}
        onToggle={(event) => setOpen(event.newState === "open")}
        aria-label="Listes personnelles"
        role="dialog"
      >
        <header className={s.listsPopoverHeading}>
          <span>Mes listes</span>
          <Action
            label="Fermer les listes"
            onClick={() => panel.current?.hidePopover()}
          >
            <X />
          </Action>
        </header>
        <ListsPreview />
      </div>
    </>
  );
}

export function ListsPreview() {
  const [lists, setLists] = useState([
    { id: 1, name: "À revoir cette semaine", selected: false },
    { id: 2, name: "Verbes du quotidien", selected: true },
  ]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  return (
    <section className={s.listPanel} aria-label="Listes personnelles">
      <span className={s.eyebrow}>Mes listes · aperçu local</span>
      {lists.map((list) => (
        <div className={s.listRow} key={list.id}>
          <Action
            label={`Ajouter ou retirer de ${list.name}`}
            pressed={list.selected}
            onClick={() =>
              setLists(
                lists.map((l) =>
                  l.id === list.id ? { ...l, selected: !l.selected } : l,
                ),
              )
            }
          >
            {list.selected ? <Check /> : <Plus />}
          </Action>
          <span>{list.name}</span>
          <Action
            label={`Renommer ${list.name}`}
            onClick={() => {
              setEditing(list.id);
              setName(list.name);
            }}
          >
            <Pencil />
          </Action>
          <Action
            label={`Supprimer la liste ${list.name}`}
            onClick={() => setLists(lists.filter((l) => l.id !== list.id))}
          >
            <Trash2 />
          </Action>
        </div>
      ))}
      <form
        className={s.answer}
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setLists(
            editing
              ? lists.map((l) =>
                  l.id === editing ? { ...l, name: name.trim() } : l,
                )
              : [
                  ...lists,
                  { id: Date.now(), name: name.trim(), selected: true },
                ],
          );
          setEditing(null);
          setName("");
        }}
      >
        <input
          aria-label={editing ? "Nouveau nom de liste" : "Nouvelle liste"}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={editing ? "Renommer la liste…" : "Nouvelle liste…"}
        />
        <button
          type="submit"
          className={`app-tooltip-trigger ${s.icon}`}
          data-tooltip={editing ? "Enregistrer le nom" : "Créer la liste"}
          aria-label={editing ? "Enregistrer le nom" : "Créer la liste"}
        >
          {editing ? <Check /> : <Plus />}
        </button>
      </form>
    </section>
  );
}

export function PracticePreview() {
  const [round, setRound] = useState(0);
  const [generating, setGenerating] = useState(false);
  const regenerate = () => {
    if (generating) return;
    setGenerating(true);
    setTimeout(() => {
      setRound((v) => v + 1);
      setAnswer("");
      setFeedback("");
      setGenerating(false);
    }, 550);
  };
  const [mode, setMode] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [translated, setTranslated] = useState(false);
  const [format, setFormat] = useState(0);
  const [copied, setCopied] = useState(false);
  const labels = [
    "Quiz contextuel",
    "Atelier de phrase",
    "Formats interactifs",
  ];
  const icons = [Sparkles, PenLine, Dumbbell];
  return (
    <>
      <div className={s.sectionIntro}>
        <div>
          <span className={s.eyebrow}>Pratique active</span>
          <h2>{labels[mode]}</h2>
          <span className={s.muted}>
            Série d’exemple {round + 1}
            {generating ? " · renouvellement…" : ""}
          </span>
        </div>
        <div className={s.miniRail}>
          {icons.map((Icon, i) => (
            <Action
              key={i}
              label={labels[i]}
              pressed={mode === i}
              onClick={() => {
                setMode(i);
                setFeedback("");
                setAnswer("");
              }}
            >
              <Icon />
            </Action>
          ))}
        </div>
      </div>
      {mode === 0 ? (
        <>
          <p className={s.definition}>
            {round % 2 === 0 ? (
              <>
                Nous <em>_______</em> nos amis à la gare.
              </>
            ) : (
              <>
                Vous <em>_______</em> votre sœur au musée.
              </>
            )}
          </p>
          <span className={s.muted}>
            Choisissez la forme correcte au présent.
          </span>
          <div className={s.quizOptions}>
            {(round % 2 === 0
              ? ["accompagne", "accompagnons", "accompagnez"]
              : ["accompagnent", "accompagnez", "accompagnons"]
            ).map((word, i) => (
              <div key={word} data-selected={answer === word}>
                <span>{word}</span>
                <Action
                  label={`Choisir ${word}`}
                  pressed={answer === word}
                  onClick={() => {
                    setAnswer(word);
                    setFeedback(
                      i === 1
                        ? round % 2 === 0
                          ? "Exactement : nous accompagnons."
                          : "Exactement : vous accompagnez."
                        : round % 2 === 0
                          ? "Avec nous, le présent prend la terminaison -ons."
                          : "Avec vous, le présent prend la terminaison -ez.",
                    );
                  }}
                >
                  {answer === word ? <Check /> : <ArrowRight />}
                </Action>
              </div>
            ))}
          </div>
        </>
      ) : mode === 1 ? (
        <>
          <p className={s.muted}>
            Utilisez accompagner dans une phrase. La correction ci-dessous est
            une démonstration locale.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFeedback(
                "Exemple de correction : Nous accompagnons nos amis à la gare. Variante naturelle : Nous allons à la gare avec nos amis.",
              );
            }}
          >
            <textarea
              className={s.sentenceInput}
              aria-label="Votre phrase"
              placeholder="Écrivez votre phrase…"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
            <button
              className={`app-tooltip-trigger ${s.icon}`}
              data-tooltip="Voir une démonstration de correction"
              aria-label="Voir une démonstration de correction"
              type="submit"
            >
              <Sparkles />
            </button>
          </form>
          {feedback && (
            <div className={s.correctionTools}>
              <Action
                label="Copier la variante"
                onClick={() => {
                  void navigator.clipboard?.writeText(
                    "Nous allons à la gare avec nos amis.",
                  );
                  setCopied(true);
                }}
              >
                {copied ? <Check /> : <Copy />}
              </Action>
              <Action
                label="Insérer la variante"
                onClick={() =>
                  setAnswer("Nous allons à la gare avec nos amis.")
                }
              >
                <PenLine />
              </Action>
              <Action
                label="Traduire la variante"
                pressed={translated}
                onClick={() => setTranslated(!translated)}
              >
                <BookOpen />
              </Action>
              {translated && (
                <span className={s.muted}>
                  We’re going to the station with our friends.
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <div className={s.tense}>
            <Action
              label="Format précédent"
              onClick={() => setFormat((format + 2) % 3)}
            >
              <ChevronLeft />
            </Action>
            <span>
              {["Texte à trous", "Remettre en ordre", "Traduction"][format]}
            </span>
            <Action
              label="Format suivant"
              onClick={() => setFormat((format + 1) % 3)}
            >
              <ChevronRight />
            </Action>
          </div>
          <p className={s.definition}>
            {
              [
                "Je vous _______ à la gare.",
                "à la gare / accompagne / Je vous",
                "I’ll come with you to the station.",
              ][format]
            }
          </p>
          <form
            className={s.answer}
            onSubmit={(e) => {
              e.preventDefault();
              setFeedback(
                format === 0
                  ? "Réponse attendue : accompagne."
                  : "Réponse attendue : Je vous accompagne à la gare.",
              );
            }}
          >
            <input
              aria-label="Votre réponse interactive"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Votre réponse…"
            />
            <button
              type="submit"
              aria-label="Vérifier l’exercice"
              className={s.icon}
            >
              <ArrowRight />
            </button>
          </form>
        </>
      )}
      <p aria-live="polite" className={s.feedback}>
        {feedback}
      </p>
      <Action label="Régénérer la pratique (aperçu)" onClick={regenerate}>
        <RefreshCw className={generating ? s.regenerating : undefined} />
      </Action>
    </>
  );
}

export function ExamplesPreview({
  onListen,
}: {
  onListen: (text: string) => void;
}) {
  const [batch, setBatch] = useState(0);
  const [busy, setBusy] = useState(false);
  const [translated, setTranslated] = useState<number[]>([]);
  const samples = [
    [
      ["Je vous accompagne à la gare.", "I’ll come with you to the station."],
      [
        "Ce plat est accompagné d’une sauce légère.",
        "This dish is served with a light sauce.",
      ],
      [
        "Elle accompagne le chanteur au piano.",
        "She accompanies the singer on the piano.",
      ],
    ],
    [
      [
        "Nous accompagnons les enfants à l’école.",
        "We take the children to school.",
      ],
      [
        "Un guide accompagne le groupe au musée.",
        "A guide accompanies the group to the museum.",
      ],
      [
        "Il a accompagné sa réponse d’un sourire.",
        "He accompanied his reply with a smile.",
      ],
    ],
  ];
  return (
    <>
      <div className={s.sectionIntro}>
        <div>
          <span className={s.eyebrow}>Le mot en situation</span>
          <h2>Trois contextes, une idée.</h2>
          <span className={s.muted}>
            {busy ? "Renouvellement de l’aperçu…" : "Exemples de démonstration"}
          </span>
        </div>
        <Action
          label="Régénérer les exemples (aperçu)"
          onClick={() => {
            if (busy) return;
            setBusy(true);
            setTimeout(() => {
              setBatch((v) => v + 1);
              setTranslated([]);
              setBusy(false);
            }, 550);
          }}
        >
          <RefreshCw className={busy ? s.regenerating : undefined} />
        </Action>
      </div>
      <div key={batch} className={s.contentEnter}>
        {samples[batch % 2].map(([text, en], i) => (
          <div className={s.exampleRow} key={text}>
            <span className={s.muted}>0{i + 1}</span>
            <div className={s.exampleText}>
              <p>
                {text
                  .split(/(accompagn\p{L}*)/gu)
                  .map((part, j) =>
                    part.startsWith("accompagn") ? (
                      <em key={j}>{part}</em>
                    ) : (
                      part
                    ),
                  )}
              </p>
              {translated.includes(i) && (
                <small className={s.muted}>{en}</small>
              )}
            </div>
            <div className={s.audioCluster}>
              <Action
                label={`Écouter l’exemple ${i + 1}`}
                onClick={() => onListen(text)}
              >
                <Volume2 />
              </Action>
              <Action
                label={`Traduire l’exemple ${i + 1}`}
                pressed={translated.includes(i)}
                onClick={() =>
                  setTranslated(
                    translated.includes(i)
                      ? translated.filter((v) => v !== i)
                      : [...translated, i],
                  )
                }
              >
                <Languages />
              </Action>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function FeatureCoverage() {
  return (
    <details className={s.coverage}>
      <summary>Fonctions prises en compte dans cette exploration</summary>
      <div>
        {[
          [
            "Fiche & apprentissage",
            "Niveau, fréquence, registre, prononciation, traduction, définition, construction, contexte, repères, pièges, statut, difficulté, favori.",
          ],
          [
            "Organisation",
            "Ajout et retrait des listes, création, renommage et suppression de listes. Filtres thématiques, navigation dans la famille, retour au mot initial, sauvegarde d’une entrée explorée.",
          ],
          [
            "Audio & assistance",
            "Prononciation du mot et des exemples, vitesse, traductions et aide en anglais, mots interactifs, enrichissement de fiche et génération de famille.",
          ],
          [
            "Relations",
            "Synonymes, antonymes et notes d’absence, anglais et distinctions d’usage, combinaisons, expressions, famille et thèmes.",
          ],
          [
            "Formes",
            "Modes, temps simples et composés, auxiliaire, participes, variantes, formes non verbales, exploration d’une forme et provenance morphologique.",
          ],
          [
            "Pratique",
            "Quiz contextuel, nouvelle génération, atelier de phrase, corrections, explications, variante naturelle, traduction, copie, réinsertion, réévaluation et formats interactifs.",
          ],
          [
            "Actions",
            "Agrandir, fermer, retour, enrichir, supprimer avec confirmation, enregistrer une entrée explorée et réviser.",
          ],
        ].map(([title, text]) => (
          <section key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </section>
        ))}
      </div>
      <p>
        Cette page est une maquette, avec des données et corrections d’exemple.
        Les opérations restent locales, sauf la lecture vocale. Elle ne remplace
        pas la fiche réelle ni ses moteurs de génération, d’analyse et de
        révision. Les champs et formats moins courants sont recensés ici pour
        leur conservation lors de l’intégration.
      </p>
    </details>
  );
}
