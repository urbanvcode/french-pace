// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import PageWash from "@/components/ui/PageWash";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import { WordIcon } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import type { SkillId } from "@/lib/skill-appearance";
import { Bank, Deck, Dots, Gap, Listen, Marked, Rows, Validate } from "./parts";
import { CorrectionScreens, ListeningScreen, QuestionScreens, ReadingScreen } from "./activities";
import s from "./page.module.css";

/* A sample, not the app: every activity in one card style, then the correction. Nothing is saved. */

type Word = { label: string; kind: string; gloss: string; english: string; example: string; hit: string };
const WORDS: Word[] = [
  { label: "renouvelable", kind: "adjectif", gloss: "Qui peut se refaire naturellement et être utilisé de nouveau.", english: "renewable", example: "Le bâtiment utilise une énergie renouvelable pour ses bureaux.", hit: "renouvelable" },
  { label: "les déchets", kind: "nom masculin pluriel", gloss: "Les choses que l’on jette après les avoir utilisées.", english: "waste", example: "L’équipe sépare les déchets avant de quitter le chantier.", hit: "déchets" },
  { label: "la biodiversité", kind: "nom féminin", gloss: "La variété des plantes et des animaux dans un lieu.", english: "biodiversity", example: "Les haies du jardin aident la biodiversité locale.", hit: "biodiversité" },
  { label: "un salaire", kind: "nom masculin", gloss: "L’argent reçu en échange de son travail.", english: "salary", example: "Elle reçoit son salaire à la fin du mois.", hit: "salaire" },
  { label: "postuler", kind: "verbe", gloss: "Présenter sa candidature pour obtenir un emploi ou une place.", english: "to apply", example: "Il va postuler au poste d’assistant logistique.", hit: "postuler" },
  { label: "se former", kind: "verbe pronominal", gloss: "Apprendre des connaissances ou des gestes pour exercer une activité.", english: "to train", example: "Elle veut se former à la réparation des vélos.", hit: "se former" },
];
const SCENE = [
  { sentence: "Au dépôt, Gaspard utilise une électricité renouvelable pour charger les vélos.", hit: "renouvelable" },
  { sentence: "Après le tri, Valentine transporte les déchets vers le centre de collecte.", hit: "déchets" },
  { sentence: "Rayan observe la biodiversité près du dépôt avant de choisir l’emplacement des bornes.", hit: "biodiversité" },
  { sentence: "Le salaire de départ dépend des heures prévues chaque semaine.", hit: "salaire" },
  { sentence: "Valentine décide de postuler dès la fin de l’entretien.", hit: "postuler" },
];
const QUESTION = {
  word: "se former",
  sentence: "Pendant deux semaines, Rayan se forme à l’entretien des vélos électriques.",
  hit: "se forme",
  options: ["Expliquer son métier à un collègue.", "Chercher un nouvel emploi ailleurs.", "Apprendre des gestes utiles à une activité."],
};
const GAPS = [
  { before: "Avant de", after: "à ce poste, Valentine relit l’offre deux fois.", answer: "postuler" },
  { before: "Rayan veut", after: "à la conduite des vélos cargo cet hiver.", answer: "se former" },
  { before: "Le dépôt trie", after: "chaque soir avant la fermeture.", answer: "les déchets" },
  { before: "Gaspard demande si le", after: "augmente après six mois.", answer: "salaire" },
];


const BANK = WORDS.map((word) => word.label.replace(/^(les|la|un|une|le|l’) /u, ""));

type Length = "short" | "long";
type Screen = "question" | "words" | "use";

function AtelierQuestion({ length }: { length: Length }) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <Deck label="Le tour des mots" progress={<Dots done={5} total={6} />} after={<Validate ready={picked !== null} hint="La correction vient à la fin." />}>
      <div className={s.hero}>
        <span className={s.heroWord}>
          <French text={QUESTION.word} />
        </span>
        <Listen word={QUESTION.word} />
      </div>
      {length === "long" ? (
        <p className={s.passage}>
          {SCENE.map((line) => (
            <span key={line.sentence} className={s.before}>
              <French text={`${line.sentence} `} />
            </span>
          ))}
          <Marked sentence={QUESTION.sentence} hit={QUESTION.hit} className={s.current} />
        </p>
      ) : (
        <p className={s.cardLine}>
          <Marked sentence={QUESTION.sentence} hit={QUESTION.hit} />
        </p>
      )}
      <p className={s.ask}>Ici, ce mot veut dire…</p>
      <Rows options={QUESTION.options} picked={picked} onPick={setPicked} label="Le sens du mot" />
    </Deck>
  );
}

function AtelierWords() {
  return (
    <div className={s.block}>
      <div className={s.spotTop}>
        <h3 className={t.panelTitle}>Vos six mots</h3>
        <span className={t.meta}>À garder en tête pour le jeu</span>
      </div>
      <ul className={s.flips}>
        {WORDS.map((word, index) => (
          <li key={word.label} className={`${s.open} motion-enter`} style={{ ["--motion-order" as string]: index }}>
            <span className={s.tileHead}>
              <span className={s.kind}>{word.kind}</span>
              <Listen word={word.label} />
            </span>
            <span className={s.tileWord}>
              <French text={word.label} />
            </span>
            <span className={s.gloss}>
              <French text={word.gloss} />
            </span>
            <span className={t.meta}>{word.english}</span>
            <span className={s.example}>
              <Marked sentence={word.example} hit={word.hit} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AtelierUse({ length }: { length: Length }) {
  const gaps = length === "long" ? GAPS : GAPS.slice(1, 2);
  const [words, setWords] = useState<(string | undefined)[]>(gaps.map(() => undefined));
  const active = words.findIndex((word) => !word);
  return (
    <Deck
      label="De mémoire"
      progress={length === "long" ? <span className={t.meta}>{words.filter(Boolean).length} trous remplis sur {gaps.length}</span> : <Dots done={1} total={4} />}
      after={<Validate ready={active < 0} hint="La correction vient à la fin." />}
    >
      <p className={length === "long" ? s.passage : s.cardLine}>
        {gaps.map((gap, index) => (
          <span key={gap.answer}>
            <French text={`${gap.before} `} />
            <Gap word={words[index]} active={index === active} onClear={() => setWords(words.map((old, at) => (at === index ? undefined : old)))} />
            <French text={` ${gap.after} `} />
          </span>
        ))}
      </p>
      <Bank words={BANK} used={words.filter((word): word is string => !!word)} onPick={(word) => active >= 0 && setWords(words.map((old, at) => (at === active ? word : old)))} />
      {length === "long" && <span className={t.meta}>Chaque mot touché va dans le trou marqué. Touchez un mot posé pour le retirer.</span>}
    </Deck>
  );
}

function AtelierScreens() {
  const [screen, setScreen] = useState<Screen>("question");
  const [length, setLength] = useState<Length>("short");
  return (
    <>
      <div className={s.switches}>
        <Tabs
          items={[
            { id: "question", label: "Une question" },
            { id: "words", label: "Vos mots du jour" },
            { id: "use", label: "De mémoire" },
          ]}
          value={screen}
          onChange={setScreen}
          label="Écran"
          variant="underline"
        />
        {screen !== "words" && (
          <Tabs
            items={[
              { id: "short", label: "Une phrase" },
              { id: "long", label: "Un texte long" },
            ]}
            value={length}
            onChange={setLength}
            label="Longueur"
          />
        )}
      </div>
      <Surface as="section" material="panel" padding="none" className={s.panel} key={`${screen}-${length}`} aria-label="Atelier">
        {screen === "question" ? <AtelierQuestion length={length} /> : screen === "words" ? <AtelierWords /> : <AtelierUse length={length} />}
      </Surface>
    </>
  );
}

type Section = "atelier" | "questions" | "reading" | "listening" | "correction";
const SECTIONS: { id: Section; label: string; skill: SkillId; idea: string; render: () => ReactNode }[] = [
  { id: "atelier", label: "Atelier", skill: "vocabulary", idea: "Votre mélange : la carte du paquet, le mot en tête, des sens sans cadres, les mots du jour en cartes ouvertes.", render: () => <AtelierScreens /> },
  { id: "questions", label: "Questions", skill: "grammar", idea: "Chaque format de question sur la même carte : choix, texte à trous, associer, remettre en ordre, classer, construire.", render: () => <QuestionScreens /> },
  { id: "reading", label: "Lecture", skill: "reading", idea: "Le texte reste ouvert à gauche, comme une page ; la question est la carte à droite. La phrase qui donne la réponse ne s’éclaire qu’à la correction.", render: () => <ReadingScreen /> },
  { id: "listening", label: "Écoute", skill: "listening", idea: "Seule la présentation des questions change : le lecteur reste celui d’aujourd’hui, au-dessus de la carte.", render: () => <ListeningScreen /> },
  { id: "correction", label: "Correction", skill: "grammar", idea: "Repensée, à comparer : revoir chaque carte du paquet, ou relire une copie corrigée. Elle n’arrive qu’à la fin.", render: () => <CorrectionScreens /> },
];

export default function ActivitiesSample() {
  const [section, setSection] = useState<Section>("atelier");
  const current = SECTIONS.find((item) => item.id === section)!;
  return (
    <div className={s.page} data-skill={current.skill}>
      <PageWash skill={current.skill} key={current.skill} />
      <header className={s.head}>
        <SectionHeading as="span" icon={WordIcon} tone={current.skill}>
          Échantillon · pas l’application
        </SectionHeading>
        <h1 className={t.pageTitle}>Les activités, repensées</h1>
        <p className={t.body}>Le style D de l’atelier pour toutes les activités et pour la correction, avec des exemples. Rien n’est enregistré.</p>
      </header>
      <Tabs items={SECTIONS.map(({ id, label }) => ({ id, label }))} value={section} onChange={setSection} label="Activité" />
      <p className={t.body}>{current.idea}</p>
      <div key={section} className={s.section}>
        {current.render()}
      </div>
    </div>
  );
}
