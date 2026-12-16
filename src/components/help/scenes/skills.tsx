// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Scenes for the six competences, text analysis, exams and workshops. */
import {
  AnalyseIcon,
  ComprehensionIcon,
  CorrectIcon,
  DictionaryIcon,
  DurationIcon,
  ExamIcon,
  ExpressionIcon,
  FrequencyIcon,
  KeywordIcon,
  LearningIcon,
  LevelIcon,
  NotionIcon,
  PerformanceIcon,
  PronounIcon,
  RecordIcon,
  RuleIcon,
  SearchIcon,
  SendIcon,
  SeriesIcon,
  SwapRoleIcon,
  TenseIcon,
  VoiceIcon,
  iconSize,
} from "@/components/ui/icons";
import { Btn, Card, Cap, Lines, Mark, Pill, at, kit as k, type SceneDef, type SceneProps } from "./kit";
import w from "./skills.module.css";

const L = (lang: SceneProps["lang"], fr: string, en: string) => (lang === "fr" ? fr : en);

/** Vocabulary: an approximate search finds the word; the dictionary grows card by card. */
function Vocabulary({ lang }: SceneProps) {
  const words = ["prévoir", "flâner", "le quai", "la monnaie", "un rendez-vous", "se méfier", "auparavant", "la marche"];
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <span className={w.field}>
          <SearchIcon size={iconSize.sm} />
          <span className={k.type} style={at(0.6, { dur: 1.6, steps: 5 })} lang="fr">
            prévu
          </span>
        </span>
        <span className={`${w.found} ${k.in}`} style={at(2.6)}>
          <Mark icon={DictionaryIcon} tone="vocabulary" />
          <span>
            <strong lang="fr">prévoir</strong>
            <br />
            <Cap>{L(lang, "« prévu » est son participe passé", "« prévu » is its past participle")}</Cap>
          </span>
        </span>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill icon={SeriesIcon} className={k.in} style={at(3.4)}>
            {L(lang, "Créer une série", "Create a series")}
          </Pill>
          <Pill icon={ExpressionIcon} className={k.in} style={at(3.6)}>
            Expressions
          </Pill>
          <Pill icon={FrequencyIcon} className={k.in} style={at(3.8)}>
            {L(lang, "Répertoire fréquent", "Frequency list")}
          </Pill>
        </span>
      </Card>
      <div className={w.deck}>
        {words.map((word, i) => (
          <span key={word} className={`${w.wordTile} ${k.pop}`} style={at(4.2 + i * (0.7 - i * 0.06))} lang="fr">
            {word}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Grammar: ask for a notion, the lesson opens step by step, then its exercises. */
function Grammar({ lang }: SceneProps) {
  const notions = [
    [TenseIcon, L(lang, "Temps", "Tenses")],
    [NotionIcon, L(lang, "Modes", "Moods")],
    [PronounIcon, L(lang, "Pronoms", "Pronouns")],
  ] as const;
  const steps = [L(lang, "Introduction", "Introduction"), "y", "en", L(lang, "y ou en ?", "y or en?"), L(lang, "Le piège", "The trap")];
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <span className={k.title}>{L(lang, "Que souhaitez-vous éclaircir ?", "What would you like to clear up?")}</span>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill icon={LevelIcon} solid>
            B1
          </Pill>
          {notions.map(([Icon, name], i) => (
            <Pill key={name} icon={Icon} className={i === 2 ? k.press : ""} style={at(1.6)} spot={i === 2 ? "notion" : undefined}>
              {name}
            </Pill>
          ))}
        </span>
        <Pill className={k.pop} style={at(2.4)} solid>
          <span lang="fr">y et en</span>
        </Pill>
      </Card>
      <Card className={k.slide} style={at(3.2)}>
        <span className={w.toggleRow}>
          <Pill solid>{L(lang, "Apprendre", "Learn")}</Pill>
          <Pill>{L(lang, "Exercices", "Exercises")}</Pill>
        </span>
        <ol className={w.steps}>
          {steps.map((step, i) => (
            <li key={step} className={k.in} style={at(3.6 + i * 0.3)}>
              <span className={w.stepDot}>
                <CorrectIcon size={iconSize.xs} className={k.pop} style={at(5.4 + i * 0.5)} />
              </span>
              <span lang="fr">{step}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

/** Text analysis: paste a text, one press, three panels: understand, notice, keep. */
function Analysis({ lang }: SceneProps) {
  const panels = [
    [ComprehensionIcon, L(lang, "Comprendre", "Understand"), L(lang, "le sens et la traduction", "meaning and translation")],
    [AnalyseIcon, L(lang, "Observer", "Notice"), L(lang, "mots, structures, liens", "words, structures, links")],
    [KeywordIcon, L(lang, "Retenir", "Keep"), L(lang, "le vocabulaire à garder", "vocabulary to keep")],
  ] as const;
  return (
    <div className={k.col}>
      <Card className={`${k.in} ${w.paste}`} style={at(0)}>
        <Lines n={3} />
        <Btn icon={AnalyseIcon} className={k.press} style={at(2)} spot="analyse">
          {L(lang, "Analyser le texte", "Analyse the text")}
        </Btn>
      </Card>
      <div className={k.grid3}>
        {panels.map(([Icon, name, line], i) => (
          <Card key={name} className={k.drop} style={at(3 + i * 0.5)}>
            <Mark icon={Icon} />
            <strong>{name}</strong>
            <Cap>{line}</Cap>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Listening: two speakers take turns, the player lights who speaks, a question waits below. */
function Listening({ lang }: SceneProps) {
  return (
    <div className={k.col}>
      <span className={w.speakers}>
        {[
          ["Malik", 0.6, 3.2],
          ["Claire", 3.2, 5.8],
        ].map(([name, from, to]) => (
          <span key={name as string} className={w.speaker}>
            <span className={w.avatarWrap}>
              <span className={`${w.halo} ${k.inOut}`} style={at(from as number, { out: to as number })} />
              <Mark icon={VoiceIcon} tone="listening" big />
            </span>
            <Cap>{name}</Cap>
          </span>
        ))}
      </span>
      <Card className={`${k.in} ${w.listenCard}`} style={at(0.3)}>
        <span className={w.track}>
          <span className={k.grow} style={at(0.5, { dur: 6 })} />
        </span>
        <span className={k.title}>{L(lang, "Pourquoi Claire est-elle en retard ?", "Why is Claire late?")}</span>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill className={k.in} style={at(6.4)}>
            {L(lang, "Son train est annulé", "Her train is cancelled")}
          </Pill>
          <Pill className={k.in} style={at(6.6)}>
            {L(lang, "Elle a oublié", "She forgot")}
          </Pill>
        </span>
      </Card>
    </div>
  );
}

/** Reading: the text as a page on the left, the question on the right, the evidence lit. */
function Reading({ lang }: SceneProps) {
  return (
    <div className={k.split}>
      <Card className={`${k.in} ${w.pageCard}`} style={at(0)} spot="page">
        <Lines n={2} />
        <span className={`${w.evidence} ${k.tint}`} style={at(4)} lang="fr">
          La bibliothèque ferme exceptionnellement à midi ce samedi.
        </span>
        <Lines n={3} />
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          {[L(lang, "Mots", "Words"), L(lang, "Liens", "Links"), L(lang, "Analyse", "Analysis"), "Notes"].map((tab) => (
            <Pill key={tab}>{tab}</Pill>
          ))}
        </span>
      </Card>
      <Card className={k.slide} style={at(1)}>
        <Cap>{L(lang, "Question 3 sur 8", "Question 3 of 8")}</Cap>
        <span className={k.title}>{L(lang, "Samedi, la bibliothèque…", "On Saturday, the library…")}</span>
        {[L(lang, "ouvre plus tard", "opens later"), L(lang, "ferme à midi", "closes at noon"), L(lang, "reste fermée", "stays closed")].map((option, i) => (
          <span key={option} className={w.option} data-spot={i === 1 ? "pick" : undefined}>
            {i === 1 ? <span className={`${w.optRight} ${k.in}`} style={at(3.4)} /> : null}
            <span className={w.optText}>
              {option}
              {i === 1 ? <CorrectIcon size={iconSize.sm} className={`${w.good} ${k.pop}`} style={at(3.4)} /> : null}
            </span>
          </span>
        ))}
      </Card>
    </div>
  );
}

/** Writing: the count climbs to the target, the text goes off, the marking comes back by criterion. */
function Writing({ lang }: SceneProps) {
  const criteria = [
    [L(lang, "Tâche", "Task"), 0.8],
    [L(lang, "Cohérence", "Coherence"), 0.65],
    [L(lang, "Lexique", "Vocabulary"), 0.7],
    [L(lang, "Grammaire", "Grammar"), 0.55],
  ] as const;
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <Lines n={4} />
        <span className={w.countRow}>
          <span className={w.count}>
            {[40, 95, 142].map((n, i) => (
              <span key={n} className={i < 2 ? k.inOut : k.in} style={at(0.4 + i * 1.2, i < 2 ? { out: 1.6 + i * 1.2 } : {})}>
                {n}
              </span>
            ))}
          </span>
          <Cap>/ 120–150 {L(lang, "mots", "words")}</Cap>
        </span>
        <Btn icon={SendIcon} className={k.press} style={at(3.8)} spot="send">
          {L(lang, "Envoyer pour l'évaluation", "Send for marking")}
        </Btn>
      </Card>
      <Card className={k.slide} style={at(4.8)}>
        <span className={w.toggleRow}>
          <span className={k.title}>{L(lang, "Mon évaluation", "My marking")}</span>
          <Pill icon={LevelIcon} className={k.pop} style={at(5.4)} solid>
            B1
          </Pill>
        </span>
        {criteria.map(([name, share], i) => (
          <span key={name} className={w.crit}>
            <Cap>{name}</Cap>
            <span className={w.track}>
              <span className={k.grow} style={{ ...at(5.8 + i * 0.3, { dur: 1.6 }), width: `${share * 100}%` }} />
            </span>
          </span>
        ))}
      </Card>
    </div>
  );
}

/** Speaking: learn, repeat, play the scene, simulate; the timer, your turn, the roles swap. */
function Speaking({ lang }: SceneProps) {
  const stages = [L(lang, "Apprendre", "Learn"), L(lang, "Répéter", "Repeat"), L(lang, "Jouer la scène", "Play the scene"), L(lang, "Simuler", "Simulate")];
  return (
    <div className={k.col}>
      <span className={w.stages}>
        {stages.map((stage, i) => (
          <span key={stage} className={w.stage}>
            <span className={`${w.stageLit} ${i < 3 ? k.inOut : k.in}`} style={at(0.5 + i * 1.5, i < 3 ? { out: 2 + i * 1.5 } : {})} />
            <span className={w.stageText}>
              {i + 1}. {stage}
            </span>
          </span>
        ))}
      </span>
      <span className={k.row}>
        <Card className={`${k.pop} ${w.mic}`} style={at(6.6)}>
          <Mark icon={RecordIcon} tone="speaking" big />
          <span className={w.timer}>
            <DurationIcon size={iconSize.sm} /> 1:45
          </span>
          <Cap>{L(lang, "À vous de parler", "Your turn to speak")}</Cap>
        </Card>
        <Pill icon={SwapRoleIcon} className={k.in} style={at(7.6)} tone="speaking">
          {L(lang, "Changer de rôle", "Swap roles")}
        </Pill>
      </span>
    </div>
  );
}

/** Exams: TCF or TEF, a timed sheet, then a level per skill and the CLB estimate. */
function Exams({ lang }: SceneProps) {
  const results = [
    ["listening", "CO", "B2"],
    ["reading", "CE", "B1"],
    ["writing", "EE", "B1"],
    ["speaking", "EO", "B1"],
  ] as const;
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <span className={w.toggleRow}>
          <Pill solid>TCF Canada</Pill>
          <Pill>TEF Canada</Pill>
        </span>
        <span className={w.sheetHead}>
          <ExamIcon size={iconSize.sm} />
          <strong>{L(lang, "Compréhension écrite", "Reading")}</strong>
          <span className={w.timer}>
            <DurationIcon size={iconSize.sm} />
            <span className={w.clock}>
              <span className={k.out} style={at(0, { out: 2.4 })}>
                60:00
              </span>
              <span className={k.in} style={at(2.4)}>
                42:13
              </span>
            </span>
          </span>
        </span>
        <span className={w.answers}>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className={`${w.bubbleDot} ${i < 7 ? k.tint : ""}`} style={at(0.8 + i * 0.25)} />
          ))}
        </span>
      </Card>
      <Card className={k.slide} style={at(4)}>
        <Cap>{L(lang, "Votre bilan", "Your results")}</Cap>
        <span className={w.results}>
          {results.map(([skill, code, level], i) => (
            <span key={code} className={`${w.result} ${k.pop}`} style={at(4.6 + i * 0.4)}>
              <Pill tone={skill} solid>
                {code}
              </Pill>
              <strong>{level}</strong>
            </span>
          ))}
        </span>
        <Pill icon={PerformanceIcon} className={k.pop} style={at(6.4)}>
          {L(lang, "Estimation NCLC 7", "Estimated CLB 7")}
        </Pill>
      </Card>
    </div>
  );
}

/** Workshops: three rounds, Découvrir, Jouer, Utiliser; a key answers; the word bank fills gaps. */
function Workshop({ lang }: SceneProps) {
  const rounds = [L(lang, "Découvrir", "Discover"), L(lang, "Jouer", "Play"), L(lang, "Utiliser", "Use")];
  return (
    <div className={k.col}>
      <span className={w.stages}>
        {rounds.map((round, i) => (
          <span key={round} className={w.stage}>
            <span className={`${w.stageLit} ${i < 2 ? k.inOut : k.in}`} style={at(0.3 + i * 2.8, i < 2 ? { out: 3.1 + i * 2.8 } : {})} />
            <span className={w.stageText}>{round}</span>
          </span>
        ))}
      </span>
      <span className={w.rounds}>
        <Card className={`${w.roundCard} ${k.inOut}`} style={at(0.5, { out: 3 })}>
          <Mark icon={RuleIcon} tone="grammar" />
          <span lang="fr">
            <strong>{L(lang, "La règle", "The rule")}</strong> : y = à + chose
          </span>
          <Pill icon={LearningIcon}>{L(lang, "Vérifiez-vous", "Check yourself")}</Pill>
        </Card>
        <Card className={`${w.roundCard} ${k.inOut}`} style={at(3.3, { out: 5.9 })}>
          <Cap>1 {L(lang, "sur", "of")} 6</Cap>
          <span lang="fr">Tu penses à ton voyage ? Oui, j&apos;___ pense.</span>
          <span className={k.row}>
            {["1  y", "2  en", "3  le"].map((option, i) => (
              <Pill key={option} className={i === 0 ? k.press : ""} style={at(4.6)} tone="grammar" solid={i === 0}>
                {option}
              </Pill>
            ))}
          </span>
        </Card>
        <Card className={`${w.roundCard} ${k.in}`} style={at(6.1)}>
          <Cap>{L(lang, "De mémoire", "From memory")}</Cap>
          <span lang="fr">
            J&apos;
            <span className={w.slot}>
              <span className={k.pop} style={at(7.2)}>
                en
              </span>
            </span>{" "}
            veux encore, et j&apos;
            <span className={w.slot}>
              <span className={k.pop} style={at(7.8)}>
                y
              </span>
            </span>{" "}
            retourne demain.
          </span>
          <span className={k.row} lang="fr">
            {["en", "y", "le", "lui"].map((word) => (
              <Pill key={word}>{word}</Pill>
            ))}
          </span>
        </Card>
      </span>
    </div>
  );
}

export const skillScenes: Record<string, SceneDef> = {
  vocabulaire: { draw: Vocabulary },
  grammaire: { draw: Grammar, pointer: [{ spot: "notion", at: 1.2 }], beats: 7 },
  "analyse-de-texte": { draw: Analysis, pointer: [{ spot: "analyse", at: 1.6 }], beats: 5 },
  ecoute: { draw: Listening },
  lecture: { draw: Reading, pointer: [{ spot: "pick", at: 3 }], beats: 6 },
  ecriture: { draw: Writing, pointer: [{ spot: "send", at: 3.4 }], beats: 7 },
  oral: { draw: Speaking },
  examens: { draw: Exams },
  ateliers: { draw: Workshop },
};

