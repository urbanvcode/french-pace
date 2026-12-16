// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Scenes for the features that work on words, text and AI jobs, everywhere in the app. */
import {
  ActivityIcon,
  AskExampleIcon,
  AskExplainIcon,
  CheckMeaningIcon,
  CommandIcon,
  CorrectIcon,
  EditIcon,
  EvidenceIcon,
  FormulaIcon,
  HintIcon,
  ListenIcon,
  NoticeIcon,
  OutlineIcon,
  PlanIcon,
  ReviewNextIcon,
  RuleIcon,
  RunNextIcon,
  SaveWordIcon,
  SearchIcon,
  SeekBackIcon,
  SpeedIcon,
  TutorNavIcon,
  WarningIcon,
  WordCardIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import { Btn, Card, Cap, Lines, Mark, Pill, Round, at, kit as k, type SceneDef, type SceneProps } from "./kit";
import w from "./scenes.module.css";

const L = (lang: SceneProps["lang"], fr: string, en: string) => (lang === "fr" ? fr : en);

/** The word menu: touch a word, its menu opens beside it, the word is saved. */
function WordMenu({ lang }: SceneProps) {
  return (
    <div className={w.menuScene}>
      <Card className={`${k.in} ${w.sentenceCard}`} style={at(0)}>
        <span className={k.big} lang="fr">
          Nous devons{" "}
          <span className={`${w.word} ${k.tint}`} style={at(2)} data-spot="word">
            prévoir
          </span>{" "}
          un plan B.
        </span>
      </Card>
      <Card className={`${k.pop} ${w.menuCard}`} style={at(2.5)}>
        <span className={w.menuHead}>
          <span className={k.title} lang="fr">
            prévoir
          </span>
          <Round icon={ListenIcon} />
        </span>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill className={k.in} style={at(3)} tone="vocabulary" solid>
            B1
          </Pill>
          <Pill className={k.in} style={at(3.3)}>
            {L(lang, "verbe", "verb")}
          </Pill>
          <Pill className={k.in} style={at(3.6)}>
            {L(lang, "courant", "everyday")}
          </Pill>
        </span>
        <span className={`${k.muted} ${k.in}`} style={at(4)}>
          {L(lang, "anticiper, organiser à l'avance", "to plan for, to foresee")}
        </span>
        <span className={w.actions}>
          {[
            [AskExampleIcon, L(lang, "Exemples", "Examples")],
            [WordCardIcon, L(lang, "Ouvrir la fiche", "Open the card")],
            [CheckMeaningIcon, L(lang, "Vérifier le sens", "Check the meaning")],
            [AskExplainIcon, L(lang, "Demander au tuteur", "Ask the tutor")],
          ].map(([Icon, label], i) => (
            <Pill key={i} icon={Icon as typeof ListenIcon} className={k.in} style={at(4.6 + i * 0.4)}>
              {label as string}
            </Pill>
          ))}
        </span>
        <span className={w.swap}>
          <Btn icon={SaveWordIcon} className={k.inOut} style={at(6.4, { out: 9 })} spot="save">
            {L(lang, "Enregistrer le mot", "Save the word")}
          </Btn>
          <Pill icon={CorrectIcon} className={k.pop} style={at(9.2)} tone="vocabulary" solid>
            {L(lang, "Dans votre dictionnaire", "In your dictionary")}
          </Pill>
        </span>
      </Card>
    </div>
  );
}

/** The word card: its tabs turn over, meaning, family, conjugation. */
function WordCard({ lang }: SceneProps) {
  const tabs = [L(lang, "Sens", "Meaning"), L(lang, "Exemples", "Examples"), L(lang, "Relations", "Relations"), L(lang, "Conjugaison", "Conjugation"), L(lang, "Pratiquer", "Practise")];
  const lit = [
    { tab: 0, from: 0.5, to: 4 },
    { tab: 2, from: 4, to: 8 },
    { tab: 3, from: 8, to: 99 },
  ];
  return (
    <Card className={`${k.in} ${w.fiche}`} style={at(0)}>
      <span className={w.ficheHead}>
        <Mark icon={WordCardIcon} tone="vocabulary" />
        <span className={k.title} lang="fr">
          prévoir
        </span>
        <Pill tone="vocabulary" solid>
          B1
        </Pill>
      </span>
      <span className={w.tabs}>
        {tabs.map((tab, i) => {
          const on = lit.find((l) => l.tab === i);
          return (
            <span key={tab} className={w.tab}>
              {on ? <span className={`${w.tabLit} ${on.to < 99 ? k.inOut : k.in}`} style={at(on.from, on.to < 99 ? { out: on.to } : {})} /> : null}
              <span className={w.tabText}>{tab}</span>
            </span>
          );
        })}
      </span>
      <span className={w.pages}>
        <span className={`${w.page} ${k.inOut}`} style={at(1, { out: 4 })}>
          <span className={k.muted}>{L(lang, "Prévoir quelque chose : l'imaginer et s'y préparer.", "To foresee something and get ready for it.")}</span>
          <span className={k.big} lang="fr" style={{ fontSize: "var(--type-md)" }}>
            On a prévu de la pluie.
          </span>
        </span>
        <span className={`${w.page} ${k.inOut}`} style={at(4.5, { out: 8 })}>
          <span className={k.row} style={{ justifyContent: "flex-start" }} lang="fr">
            {["la prévision", "prévisible", "imprévu", "anticiper"].map((word, i) => (
              <Pill key={word} className={k.pop} style={at(4.8 + i * 0.4)}>
                {word}
              </Pill>
            ))}
          </span>
        </span>
        <span className={`${w.page} ${k.in}`} style={at(8.5)} lang="fr">
          {["je prévois", "tu prévois", "il prévoit", "nous prévoyons"].map((form, i) => (
            <span key={form} className={`${w.conj} ${k.in}`} style={at(8.7 + i * 0.35)}>
              {form}
              <ListenIcon size={iconSize.sm} />
            </span>
          ))}
        </span>
      </span>
    </Card>
  );
}

/** Ask the tutor: a wrong answer, one press, the tutor opens with it already attached. */
function AskTutor({ lang }: SceneProps) {
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <Cap>{L(lang, "Exercice", "Exercise")}</Cap>
        <span className={k.big} lang="fr" style={{ fontSize: "var(--type-lg)" }}>
          Il faut que tu <span className={w.wrongWord}>viens</span> <span className={w.rightWord}>viennes</span>.
        </span>
        <Btn icon={AskExplainIcon} className={k.press} style={at(3)} spot="ask">
          {L(lang, "Demander au tuteur", "Ask the tutor")}
        </Btn>
      </Card>
      <Card className={`${k.slide} ${w.tutorPanel}`} style={at(3.5)}>
        <span className={w.panelHead}>
          <Mark icon={TutorNavIcon} />
          <span className={k.title}>{L(lang, "Tuteur", "Tutor")}</span>
        </span>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill className={k.pop} style={at(4)}>
            {L(lang, "L'exercice", "The exercise")}
          </Pill>
          <Pill className={k.pop} style={at(4.3)}>
            {L(lang, "Votre réponse", "Your answer")}
          </Pill>
        </span>
        <span className={w.ask} lang="fr">
          <span className={k.type} style={at(5, { dur: 3, steps: 26 })}>
            Pourquoi pas l&apos;indicatif ?
          </span>
        </span>
        <span className={`${w.answer} ${k.in}`} style={at(8.5)}>
          <strong lang="fr">Il faut que → subjonctif.</strong>
          <span className={k.muted}>{L(lang, "« Il faut que » exprime une nécessité : le verbe qui suit est au subjonctif.", "« Il faut que » expresses a need: the next verb is in the subjunctive.")}</span>
        </span>
      </Card>
    </div>
  );
}

/** Search: Ctrl + K, a few letters, words, rules and a creation in one list. */
function Search({ lang }: SceneProps) {
  const rows = [
    { icon: WordCardIcon, text: L(lang, "prévoir · fiche du mot", "prévoir · word card") },
    { icon: RuleIcon, text: L(lang, "Le futur simple · grammaire", "The futur simple · grammar") },
    { icon: ActivityIcon, text: L(lang, "Créer une activité sur « prévoir »", "Create an activity on « prévoir »") },
  ];
  return (
    <div className={k.col}>
      <span className={k.row}>
        <span className={`${w.key} ${k.press}`} style={at(0.5)}>
          <CommandIcon size={iconSize.sm} /> Ctrl
        </span>
        <span className={`${w.key} ${k.press}`} style={at(0.8)}>
          K
        </span>
      </span>
      <Card className={`${k.pop} ${w.searchBox}`} style={at(1.6)}>
        <span className={w.searchField}>
          <SearchIcon size={iconSize.md} />
          <span className={k.type} style={at(2.4, { dur: 2.4, steps: 12 })} lang="fr">
            mot: prévues
          </span>
        </span>
        {rows.map((row, i) => (
          <span key={i} className={`${w.result} ${k.in}`} style={at(5 + i * 0.5)}>
            <row.icon size={iconSize.sm} />
            {row.text}
          </span>
        ))}
      </Card>
    </div>
  );
}

/** The jobs queue: each job shows its step and time; one finishes, one waits its turn. */
function Queue({ lang }: SceneProps) {
  return (
    <Card className={`${k.in} ${w.queue}`} style={at(0)}>
      <span className={w.panelHead}>
        <Mark icon={RunNextIcon} />
        <span className={k.title}>{L(lang, "Vos générations", "Your generations")}</span>
      </span>
      <span className={`${w.job} ${k.in}`} style={at(1)}>
        <span className={w.jobTop}>
          <span>{L(lang, "Écoute · À la gare", "Listening · At the station")}</span>
          <Pill icon={CorrectIcon} className={k.pop} style={at(6)} tone="listening" solid>
            {L(lang, "Prête", "Ready")}
          </Pill>
        </span>
        <span className={w.bar}>
          <span className={k.grow} style={at(1.2, { dur: 4.6 })} />
        </span>
        <Cap>{L(lang, "Vérification des questions · 1 min 40", "Checking the questions · 1 min 40")}</Cap>
      </span>
      <span className={`${w.job} ${k.in}`} style={at(1.6)}>
        <span className={w.jobTop}>
          <span>{L(lang, "Fiche · prévoir", "Card · prévoir")}</span>
        </span>
        <span className={w.bar}>
          <span className={k.grow} style={at(2, { dur: 8 })} />
        </span>
        <Cap>{L(lang, "Rédaction · 0 min 35", "Writing · 0 min 35")}</Cap>
      </span>
      <span className={`${w.job} ${k.in}`} style={at(2.2)}>
        <span className={w.jobTop}>
          <span>{L(lang, "Atelier · le subjonctif", "Workshop · the subjunctive")}</span>
          <Pill icon={RunNextIcon} className={k.press} style={at(8)} spot="next">
            {L(lang, "Lancer ensuite", "Run next")}
          </Pill>
        </span>
        <Cap>{L(lang, "En attente", "Waiting")}</Cap>
      </span>
    </Card>
  );
}

/** While something is prepared: plan, writing, a second reader checks each question, ready. */
function Preparing({ lang }: SceneProps) {
  const stations = [
    { icon: PlanIcon, label: L(lang, "Plan", "Plan"), at: 0.5 },
    { icon: EditIcon, label: L(lang, "Rédaction", "Writing"), at: 2.5 },
    { icon: ReviewNextIcon, label: L(lang, "Vérification", "Checking"), at: 5 },
    { icon: CorrectIcon, label: L(lang, "Prêt", "Ready"), at: 10.5 },
  ];
  return (
    <div className={w.pipe}>
      {stations.map((station, i) => (
        <div key={station.label} className={w.station}>
          {i > 0 ? (
            <span className={w.link}>
              <span className={k.grow} style={at(station.at - 1.2, { dur: 1 })} />
            </span>
          ) : null}
          <span className={`${k.pop} ${w.stationMark}`} style={at(station.at)}>
            <Mark icon={station.icon} big />
            <Cap>{station.label}</Cap>
          </span>
          {i === 1 ? <Lines n={3} className={`${k.in} ${w.under}`} style={at(3)} /> : null}
          {i === 2 ? (
            <span className={w.checks}>
              <Pill icon={CorrectIcon} className={k.pop} style={at(6)}>
                Q1
              </Pill>
              <span className={w.swapSmall}>
                <Pill icon={WarningIcon} className={k.popOut} style={at(7, { out: 8.6 })}>
                  Q2
                </Pill>
                <Pill icon={CorrectIcon} className={k.pop} style={at(8.8)}>
                  Q2
                </Pill>
              </span>
              <Pill icon={CorrectIcon} className={k.pop} style={at(9.4)}>
                Q3
              </Pill>
              <Cap className={k.in} style={at(7.4)}>
                {L(lang, "Q2 réécrite", "Q2 rewritten")}
              </Cap>
            </span>
          ) : null}
          {i === 3 ? (
            <Pill icon={NoticeIcon} className={k.pop} style={at(11.2)} solid>
              {L(lang, "C'est prêt", "It's ready")}
            </Pill>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** Sound and the player: karaoke follows the words, slower speed, ten seconds back. */
function Sound({ lang }: SceneProps) {
  const words = ["Le", "train", "pour", "Lyon", "partira", "du", "quai", "trois."];
  return (
    <Card className={`${k.in} ${w.player}`} style={at(0)}>
      <span className={w.panelHead}>
        <Mark icon={ListenIcon} tone="listening" />
        <span className={k.title}>{L(lang, "Écoute · À la gare", "Listening · At the station")}</span>
      </span>
      <span className={w.bar}>
        <span className={k.grow} style={at(1, { dur: 8 })} />
      </span>
      <span className={w.karaoke} lang="fr">
        {words.map((word, i) => (
          <span key={i} className={`${w.kword} ${k.tint}`} style={at(1.5 + i * 0.6)}>
            {word}
          </span>
        ))}
      </span>
      <span className={k.row}>
        <Round icon={SeekBackIcon} className={k.press} style={at(8)} spot="back" />
        {["0,75×", "1×", "1,25×"].map((speed) => (
          <Pill key={speed} icon={speed === "0,75×" ? SpeedIcon : undefined} className={speed === "0,75×" ? k.press : ""} style={at(6)} spot={speed === "0,75×" ? "slow" : undefined}>
            {speed}
          </Pill>
        ))}
      </span>
    </Card>
  );
}

/** Writing help: accents under the text, suggestions while typing, formulas with gaps. */
function WritingAid({ lang }: SceneProps) {
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <span className={`${w.editor} ${k.rel}`} lang="fr">
          <span className={k.type} style={at(0.5, { dur: 2.4, steps: 18 })}>
            Je vous écris pour
          </span>{" "}
          <span className={k.type} style={at(6.4, { dur: 1.6, steps: 16 })}>
            vous informer que
          </span>
          <span className={`${w.suggest} ${k.inOut}`} style={at(3.4, { out: 6.2 })}>
            <span className={`${w.suggestRow} ${k.press}`} style={at(5.4)} data-spot="sug">
              vous informer que <Pill>Tab</Pill>
            </span>
            <span className={w.suggestRow}>vous demander si</span>
          </span>
        </span>
        <span className={w.accents} lang="fr">
          {["à", "â", "ç", "é", "è", "ê", "î", "ô", "œ", "ù"].map((key) => (
            <span key={key} className={w.accent}>
              {key}
            </span>
          ))}
        </span>
      </Card>
      <Card className={k.slide} style={at(1)}>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill icon={HintIcon}>{L(lang, "Idées", "Ideas")}</Pill>
          <Pill icon={OutlineIcon}>Plan</Pill>
          <Pill icon={FormulaIcon} className={k.press} style={at(8.8)} spot="formula">
            {L(lang, "Formules", "Formulas")}
          </Pill>
        </span>
        <span className={`${w.formula} ${k.in}`} style={at(9.4)} lang="fr">
          J&apos;ai le plaisir de <span className={w.gap} /> votre <span className={w.gap} />.
        </span>
      </Card>
    </div>
  );
}

/** Quizzes: an answer, the right one beside it, the evidence, the round in dots. */
function Quiz({ lang }: SceneProps) {
  const options = [
    { text: L(lang, "À la gare", "At the station"), right: true },
    { text: L(lang, "À l'aéroport", "At the airport"), right: false, spot: "pick" },
    { text: L(lang, "Au marché", "At the market"), right: false },
  ];
  return (
    <Card className={`${k.in} ${w.quiz}`} style={at(0)}>
      <span className={k.title}>{L(lang, "Où se passe la scène ?", "Where does the scene happen?")}</span>
      {options.map((option, i) => (
        <span key={i} className={w.option} data-spot={option.spot}>
          {option.right ? <span className={`${w.optRight} ${k.in}`} style={at(3.8)} /> : null}
          {option.spot ? <span className={`${w.optWrong} ${k.in}`} style={at(3)} /> : null}
          <span className={w.optText}>
            {option.text}
            {option.right ? <CorrectIcon size={iconSize.sm} className={`${w.good} ${k.pop}`} style={at(3.8)} /> : null}
            {option.spot ? <WrongIcon size={iconSize.sm} className={`${w.bad} ${k.pop}`} style={at(3)} /> : null}
          </span>
        </span>
      ))}
      <span className={`${w.evidence} ${k.in}`} style={at(5)}>
        <EvidenceIcon size={iconSize.sm} />
        <span lang="fr">« Le train pour Lyon partira du quai trois. »</span>
      </span>
      <span className={w.dots}>
        {[true, false, true, true, null, null].map((state, i) => (
          <span key={i} className={`${w.dot} ${k.pop}`} data-state={state === null ? "todo" : state ? "right" : "wrong"} style={at(6.5 + i * 0.2)} />
        ))}
        <Cap className={k.in} style={at(7.8)}>
          {L(lang, "Revoir le paquet", "Review the round")}
        </Cap>
      </span>
    </Card>
  );
}

export const wordScenes: Record<string, SceneDef> = {
  "menu-du-mot": { draw: WordMenu, pointer: [{ spot: "word", at: 1.6 }, { spot: "save", at: 8.2 }], beats: 11 },
  "fiche-du-mot": { draw: WordCard },
  "demander-au-tuteur": { draw: AskTutor, pointer: [{ spot: "ask", at: 2.6 }], beats: 10 },
  recherche: { draw: Search },
  "file-des-travaux": { draw: Queue, pointer: [{ spot: "next", at: 7.6 }], beats: 10 },
  "pendant-une-preparation": { draw: Preparing },
  "carte-son": { draw: Sound, pointer: [{ spot: "slow", at: 5.6 }, { spot: "back", at: 7.6 }], beats: 10 },
  "aide-a-l-ecriture": { draw: WritingAid, pointer: [{ spot: "sug", at: 5 }, { spot: "formula", at: 8.4 }], beats: 11 },
  quiz: { draw: Quiz, pointer: [{ spot: "pick", at: 2.6 }], beats: 9 },
};

