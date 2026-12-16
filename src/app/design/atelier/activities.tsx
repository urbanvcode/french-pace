// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import Chip from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import { CorrectIcon, MoveDownIcon, MoveUpIcon, NextIcon, PreviousIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { Bank, Deck, Dots, Gap, Marked, Rows, Validate } from "./parts";
import s from "./page.module.css";

/* The other activities in the atelier's card style. Sample content, nothing read or saved. */

const later = <Validate ready hint="" label="Valider" />;
const hint = "La correction vient à la fin.";

/* ---- Questions ---------------------------------------------------------------------------------- */

function Choice() {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <Deck label="Grammaire · Le passé composé" progress={<Dots done={2} total={8} />} after={<Validate ready={picked !== null} hint={hint} />}>
      <p className={s.cardLine}>
        <French text="Hier soir, nous ___ au cinéma avec les voisins." />
      </p>
      <p className={s.ask}>Quelle forme complète la phrase ?</p>
      <Rows options={["sommes allés", "avons allé", "sommes allé", "allions"]} picked={picked} onPick={setPicked} label="La forme" />
    </Deck>
  );
}

const DIALOGUE = [
  { who: "Lina", before: "La salle est", after: "ouverte le soir ?" },
  { who: "Omar", before: "Oui, et", after: "le dimanche, elle reste fermée." },
  { who: "Lina", before: "Dommage, c’est", after: "le jour où j’ai le temps." },
];
function GapText() {
  const [words, setWords] = useState<(string | undefined)[]>(DIALOGUE.map(() => undefined));
  const active = words.findIndex((word) => !word);
  return (
    <Deck label="Complétez le dialogue" progress={<span className={t.meta}>{words.filter(Boolean).length} sur {DIALOGUE.length}</span>} after={<Validate ready={active < 0} hint={hint} />}>
      <div className={s.dialogue}>
        {DIALOGUE.map((line, index) => (
          <p key={index} className={s.line}>
            <span className={s.who}>{line.who}</span>
            <span className={s.passage}>
              <French text={`${line.before} `} />
              <Gap word={words[index]} active={index === active} onClear={() => setWords(words.map((old, at) => (at === index ? undefined : old)))} />
              <French text={` ${line.after}`} />
            </span>
          </p>
        ))}
      </div>
      <Bank words={["désormais", "en revanche", "justement", "pourtant"]} used={words.filter((word): word is string => !!word)} onPick={(word) => active >= 0 && setWords(words.map((old, at) => (at === active ? word : old)))} />
    </Deck>
  );
}

const PAIRS = { words: ["un atelier", "une visite", "un prêt"], meanings: ["le fait de donner pour un temps", "une activité en petit groupe", "un déplacement chez quelqu’un"] };
function Match() {
  const [open, setOpen] = useState(0);
  const [links, setLinks] = useState<Record<number, number>>({});
  const placed = Object.values(links);
  const place = (meaning: number) => {
    const next = { ...links, [open]: meaning };
    setLinks(next);
    const free = PAIRS.words.findIndex((_, word) => next[word] === undefined);
    if (free >= 0) setOpen(free);
  };
  const take = (word: number) => {
    const next = { ...links };
    delete next[word];
    setLinks(next);
    setOpen(word);
  };
  return (
    <Deck label="Associez chaque mot à son sens" progress={<span className={t.meta}>{placed.length} sur 3</span>} after={<Validate ready={placed.length === 3} hint={hint} />}>
      <div className={s.pairs}>
        {PAIRS.words.map((word, index) => {
          const meaning = links[index];
          return (
            <div key={word} className={s.pairRow} data-open={open === index && meaning === undefined ? true : undefined}>
              <SurfaceButton className={s.pairWord} aria-pressed={open === index} onClick={() => (meaning === undefined ? setOpen(index) : take(index))}>
                {word}
              </SurfaceButton>
              {meaning === undefined ? (
                <span className={s.slot} aria-label={open === index ? "Choisissez son sens ci-dessous" : "Sens à placer"}>
                  {open === index ? "Son sens…" : ""}
                </span>
              ) : (
                <SurfaceButton className={`${s.placedMeaning} motion-settle`} onClick={() => take(index)} aria-label={`Retirer : ${PAIRS.meanings[meaning]}`}>
                  <French text={PAIRS.meanings[meaning]} inRow />
                </SurfaceButton>
              )}
            </div>
          );
        })}
      </div>
      <div className={s.bank} role="group" aria-label="Les sens à placer">
        {PAIRS.meanings.map((meaning, index) =>
          placed.includes(index) ? null : (
            <SurfaceButton key={meaning} className={`${s.chip} motion-fade-in`} onClick={(event) => event.currentTarget.contains(event.target as Node) && place(index)}>
              <French text={meaning} inRow />
            </SurfaceButton>
          ),
        )}
      </div>
      <span className={t.meta}>Touchez un sens : il va se placer à côté du mot choisi. Touchez-le à nouveau pour le reprendre.</span>
    </Deck>
  );
}

function Order() {
  const [items, setItems] = useState(["Les habitants laissent un mot.", "La bibliothèque ouvre sans personnel.", "Les bibliothécaires lisent les mots le lendemain."]);
  const move = (from: number, to: number) => {
    const next = [...items];
    [next[from], next[to]] = [next[to], next[from]];
    setItems(next);
  };
  return (
    <Deck label="Remettez les étapes dans l’ordre du récit" progress={<Dots done={4} total={8} />} after={later}>
      <ol className={s.order}>
        {items.map((item, index) => (
          <li key={item} className={s.orderItem}>
            <span className={s.letter}>{index + 1}</span>
            <span className={s.grow}>
              <French text={item} inRow />
            </span>
            <ControlGroup aria-label="Déplacer">
              <ControlButton variant="icon" size="row" tooltip="Monter" aria-label="Monter" disabled={!index} onClick={() => move(index, index - 1)}>
                <MoveUpIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
              <ControlButton variant="icon" size="row" tooltip="Descendre" aria-label="Descendre" disabled={index === items.length - 1} onClick={() => move(index, index + 1)}>
                <MoveDownIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
            </ControlGroup>
          </li>
        ))}
      </ol>
    </Deck>
  );
}

const CLASSIFY = ["La fréquentation a doublé.", "Le soir attire le plus de monde.", "Les écoles veulent le même système."];
function Classify() {
  const [sorted, setSorted] = useState<Record<number, string>>({});
  return (
    <Deck label="Classez ces informations" progress={<Dots done={5} total={8} />} after={<Validate ready={Object.keys(sorted).length === CLASSIFY.length} hint={hint} />}>
      <ul className={s.order}>
        {CLASSIFY.map((item, index) => (
          <li key={item} className={s.orderItem}>
            <span className={s.grow}>
              <French text={item} inRow />
            </span>
            <span className={s.pair} role="radiogroup" aria-label={item}>
              {["Dit dans le texte", "Pas dans le texte"].map((side) => (
                <Chip key={side} selected={sorted[index] === side} role="radio" aria-checked={sorted[index] === side} onClick={() => setSorted({ ...sorted, [index]: side })}>
                  {side}
                </Chip>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Deck>
  );
}

const TILES = ["Je", "le", "lui", "ai", "rendu", "hier"];
function Build() {
  const [placed, setPlaced] = useState<number[]>([]);
  return (
    <Deck label="Construisez la phrase" progress={<Dots done={6} total={8} />} after={<Validate ready={placed.length === TILES.length} hint={hint} />}>
      <p className={s.cardLine}>
        <French text="Vous avez rendu le livre à Paul ? — Oui, …" />
      </p>
      <p className={s.built} aria-label="Votre phrase">
        {placed.length ? (
          placed.map((tile, index) => (
            <SurfaceButton key={tile} className={s.gapFilled} onClick={() => setPlaced(placed.filter((_, at) => at !== index))} aria-label={`Retirer ${TILES[tile]}`}>
              {TILES[tile]}
            </SurfaceButton>
          ))
        ) : (
          <span className={t.meta}>Touchez les mots dans l’ordre.</span>
        )}
      </p>
      <Bank words={TILES} used={placed.map((tile) => TILES[tile])} onPick={(word) => setPlaced([...placed, TILES.indexOf(word)])} label="Les mots de la phrase" />
    </Deck>
  );
}

type Format = "choice" | "gaps" | "match" | "order" | "classify" | "build";
const FORMATS: { id: Format; label: string; view: () => React.ReactNode }[] = [
  { id: "choice", label: "Choix", view: () => <Choice /> },
  { id: "gaps", label: "Texte à trous", view: () => <GapText /> },
  { id: "match", label: "Associer", view: () => <Match /> },
  { id: "order", label: "Remettre en ordre", view: () => <Order /> },
  { id: "classify", label: "Classer", view: () => <Classify /> },
  { id: "build", label: "Construire", view: () => <Build /> },
];
export function QuestionScreens() {
  const [format, setFormat] = useState<Format>("choice");
  return (
    <>
      <Tabs items={FORMATS.map(({ id, label }) => ({ id, label }))} value={format} onChange={setFormat} label="Format" variant="underline" />
      <Surface as="section" material="panel" padding="none" className={s.panel} key={format} aria-label="Question">
        {FORMATS.find((item) => item.id === format)!.view()}
      </Surface>
    </>
  );
}

/* ---- Lecture ------------------------------------------------------------------------------------ */

const TEXT = [
  "Depuis septembre, la bibliothèque du quartier ouvre aussi le soir, sans personnel. Les habitants entrent avec leur carte, empruntent seuls et laissent un mot s’ils cherchent un titre.",
  "La fréquentation a doublé, surtout le soir. Les bibliothécaires, eux, lisent les mots le lendemain et passent désormais plus de temps à animer des ateliers qu’à gérer les prêts.",
  "Les écoles voisines aimeraient maintenant le même système, mais la mairie attend un premier bilan avant de décider.",
];
export function ReadingScreen() {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <Surface as="section" material="panel" padding="none" className={s.panel} aria-label="Lecture">
      <div className={s.reading}>
        <article className={s.paper}>
          <span className={t.label}>Le texte</span>
          <h3 className={s.paperTitle}>La bibliothèque qui ne ferme plus</h3>
          {TEXT.map((paragraph, index) => (
            <p key={index} className={s.reader}>
              <French text={paragraph} />
            </p>
          ))}
        </article>
        <div className={s.readingSide}>
          <Deck label="Compréhension écrite" progress={<Dots done={0} total={5} />} after={<Validate ready={picked !== null} hint={hint} />}>
            <p className={s.ask}>Que peut-on dire du rôle des bibliothécaires depuis cette expérience ?</p>
            <Rows
              options={["Ils travaillent dans les écoles.", "Ils s’occupent davantage d’animation que de prêt.", "Ils ouvrent la bibliothèque le soir.", "Ils vérifient les cartes à l’entrée."]}
              picked={picked}
              onPick={setPicked}
              label="La réponse"
            />
          </Deck>
        </div>
      </div>
    </Surface>
  );
}

/* ---- Écoute ------------------------------------------------------------------------------------- */

export function ListeningScreen() {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <Surface as="section" material="panel" padding="none" className={s.panel} aria-label="Écoute">
      <div className={s.block}>
        <div className={s.keep}>
          <span className={t.label}>Le lecteur d’aujourd’hui</span>
          <span className={t.meta}>Inchangé : il reste à sa place, au-dessus des questions.</span>
        </div>
        <Deck label="Compréhension orale · À la gare" progress={<Dots done={1} total={6} />} after={<Validate ready={picked !== null} hint={hint} />}>
          <p className={s.ask}>Pourquoi Inès doit-elle changer de train ?</p>
          <Rows options={["Son train est supprimé.", "Elle a manqué la correspondance.", "Le quai a changé.", "Son billet n’est pas valable."]} picked={picked} onPick={setPicked} label="La réponse" />
        </Deck>
      </div>
    </Surface>
  );
}

/* ---- Correction ------------------------------------------------------------------------------- */

type Mark = { n: number; round: string; stem: string; hit?: string; ask: string; options: string[]; given: number; right: number; why: string };
const MARKS: Mark[] = [
  { n: 1, round: "Découvrir", stem: "Pendant deux semaines, Rayan se forme à l’entretien des vélos électriques.", hit: "se forme", ask: "Ici, ce mot veut dire…", options: ["Expliquer son métier à un collègue.", "Chercher un nouvel emploi ailleurs.", "Apprendre des gestes utiles à une activité."], given: 2, right: 2, why: "Se former, c’est apprendre un métier ou une activité." },
  { n: 2, round: "Découvrir", stem: "Après le tri, Valentine transporte les déchets vers le centre de collecte.", hit: "déchets", ask: "Ici, ce mot veut dire…", options: ["Les objets gardés pour un autre usage.", "Les choses dont on se débarrasse.", "Les produits rangés dans un entrepôt."], given: 0, right: 1, why: "Les déchets sont jetés : on s’en débarrasse, on ne les garde pas." },
  { n: 3, round: "Découvrir", stem: "Rayan observe la biodiversité près du dépôt.", hit: "biodiversité", ask: "Ici, ce mot veut dire…", options: ["La qualité de l’air.", "La variété des êtres vivants d’un lieu.", "La quantité de pluie."], given: 1, right: 1, why: "Bio- pour la vie, diversité pour la variété." },
  { n: 4, round: "Jouer", stem: "Le ___ de départ dépend des heures prévues chaque semaine.", ask: "Quel mot va avec « de départ » ?", options: ["salaire", "déchet", "poste"], given: 0, right: 0, why: "On parle d’un salaire de départ, celui du premier mois." },
  { n: 5, round: "Jouer", stem: "Valentine décide de ___ dès la fin de l’entretien.", ask: "Quel mot complète la phrase ?", options: ["postuler", "se former", "trier"], given: 1, right: 0, why: "Après un entretien, on postule à un poste ; on se forme à une activité." },
  { n: 6, round: "Utiliser", stem: "Rayan veut ___ à la conduite des vélos cargo cet hiver.", ask: "De mémoire", options: ["postuler", "se former", "trier"], given: 0, right: 1, why: "« À la conduite » est une activité qu’on apprend : on s’y forme." },
];
const ROUNDS = ["Découvrir", "Jouer", "Utiliser"];
const wrong = MARKS.filter((item) => item.given !== item.right);

/** The score in words and a dot for every answer, round by round. A dot opens its question. */
function ScoreMap({ open, onOpen, wide = false }: { open?: number; onOpen?: (n: number) => void; wide?: boolean }) {
  return (
    <div className={s.score} data-wide={wide || undefined}>
      <p className={s.scoreLine}>
        <b>{MARKS.length - wrong.length}</b> sur {MARKS.length}
      </p>
      <p className={t.body}>
        {wrong.length} réponses à revoir. Elles reviendront dans La Revanche, avec de nouvelles phrases.
      </p>
      <div className={s.map}>
        {ROUNDS.map((round) => (
          <div key={round} className={s.mapRound}>
            <span className={t.meta}>{round}</span>
            <span className={s.mapDots}>
              {MARKS.filter((item) => item.round === round).map((item) => (
                <SurfaceButton
                  key={item.n}
                  className={s.mapDot}
                  data-state={item.given === item.right ? "right" : "wrong"}
                  aria-current={open === item.n || undefined}
                  aria-label={`Question ${item.n}, ${item.given === item.right ? "juste" : "à revoir"}`}
                  onClick={() => onOpen?.(item.n)}
                >
                  {item.given === item.right ? <CorrectIcon size={iconSize.xs} aria-hidden="true" /> : <WrongIcon size={iconSize.xs} aria-hidden="true" />}
                </SurfaceButton>
              ))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One question as it was played, now marked where it stood. */
function MarkedCard({ item }: { item: Mark }) {
  const fill = item.stem.includes("___");
  return (
    <>
      {item.hit ? (
        <p className={s.cardLine}>
          <Marked sentence={item.stem} hit={item.hit} />
        </p>
      ) : (
        <p className={s.cardLine}>
          <French text={item.stem.replace("___", item.options[item.right])} />
        </p>
      )}
      <p className={s.ask}>{fill ? item.ask : item.ask}</p>
      <div className={s.rows}>
        {item.options.map((option, index) => {
          const state = index === item.right ? "right" : index === item.given ? "wrong" : "other";
          return (
            <div key={option} className={s.markRow} data-state={state}>
              <span className={s.letter}>{state === "right" ? <CorrectIcon size={iconSize.sm} aria-hidden="true" /> : state === "wrong" ? <WrongIcon size={iconSize.sm} aria-hidden="true" /> : "ABC"[index]}</span>
              <span className={s.grow}>
                <French text={option} inRow />
              </span>
              {index === item.given && <span className={s.mine}>Votre réponse</span>}
            </div>
          );
        })}
      </div>
      <p className={s.because}>
        <French text={item.why} />
      </p>
    </>
  );
}

function ReviewDeck() {
  const [onlyWrong, setOnlyWrong] = useState(true);
  const list = onlyWrong ? wrong : MARKS;
  const [at, setAt] = useState(0);
  const item = list[Math.min(at, list.length - 1)];
  const position = list.indexOf(item);
  return (
    <div className={s.reviewLayout}>
      <ScoreMap
        open={item.n}
        onOpen={(n) => {
          const inList = list.findIndex((one) => one.n === n);
          if (inList >= 0) setAt(inList);
          else {
            setOnlyWrong(false);
            setAt(MARKS.findIndex((one) => one.n === n));
          }
        }}
      />
      <div className={s.block}>
        <div className={s.spotTop}>
          <Chip selected={onlyWrong} onClick={() => (setOnlyWrong(!onlyWrong), setAt(0))}>
            Seulement les erreurs
          </Chip>
          <span className={s.listens}>
            <span className={t.meta}>
              {position + 1} sur {list.length}
            </span>
            <ControlGroup aria-label="Parcourir">
              <ControlButton variant="icon" size="row" tooltip="Précédente" aria-label="Précédente" disabled={!position} onClick={() => setAt(position - 1)}>
                <PreviousIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
              <ControlButton variant="icon" size="row" tooltip="Suivante" aria-label="Suivante" disabled={position === list.length - 1} onClick={() => setAt(position + 1)}>
                <NextIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
            </ControlGroup>
          </span>
        </div>
        <Deck key={item.n} label={`${item.round} · question ${item.n}`}>
          <MarkedCard item={item} />
        </Deck>
      </div>
    </div>
  );
}

/** The whole activity as one corrected page: answers marked in the text, the reasons in the margin. */
function ReviewCopy() {
  return (
    <div className={s.block}>
      <ScoreMap wide />
      <article className={s.copy}>
        {ROUNDS.map((round) => (
          <section key={round} className={s.copyRound} aria-label={round}>
            <span className={t.label}>{round}</span>
            {MARKS.filter((item) => item.round === round).map((item) => {
              const ok = item.given === item.right;
              const given = item.options[item.given];
              const right = item.options[item.right];
              return (
                <div key={item.n} className={s.copyItem} data-state={ok ? "right" : "wrong"}>
                  <span className={s.copyNumber}>{item.n}</span>
                  <p className={s.copyText}>
                    {item.stem.includes("___") ? (
                      <>
                        <French text={`${item.stem.split("___")[0]}`} />
                        {!ok && <s className={s.struck}>{given}</s>}
                        <span className={s.fixed}>{right}</span>
                        <French text={`${item.stem.split("___")[1]}`} />
                      </>
                    ) : (
                      <>
                        <Marked sentence={item.stem} hit={item.hit!} />
                        <span className={s.meaningLine}>
                          {!ok && <s className={s.struck}>{given}</s>}
                          <span className={s.fixed}>{right}</span>
                        </span>
                      </>
                    )}
                  </p>
                  <span className={s.margin}>
                    {ok ? <CorrectIcon size={iconSize.sm} aria-label="Juste" /> : <French text={item.why} />}
                  </span>
                </div>
              );
            })}
          </section>
        ))}
      </article>
    </div>
  );
}

export function CorrectionScreens() {
  const [way, setWay] = useState<"deck" | "copy">("deck");
  return (
    <>
      <Tabs
        items={[
          { id: "deck", label: "A · Revoir le paquet" },
          { id: "copy", label: "B · La copie corrigée" },
        ]}
        value={way}
        onChange={setWay}
        label="Correction"
        variant="underline"
      />
      <Surface as="section" material="panel" padding="none" className={s.panel} key={way} aria-label="Correction">
        {way === "deck" ? <ReviewDeck /> : <ReviewCopy />}
      </Surface>
    </>
  );
}
