// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { MenuItem } from "@/components/ui/Popover";
import TextArea from "@/components/ui/TextArea";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { AiIcon, ConfirmIcon, CopyIcon, FlagIcon, HintIcon, HistoryIcon, InfoIcon, ModelAnswerIcon, PhrasesIcon, RefreshIcon, RevealIcon, SequenceIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { assistCopyText, type AssistAction, type AssistContent } from "@/lib/writing/assistance";
import { ideaCards } from "@/lib/writing/presentation";
import { AID_ACTIONS, type WritingAids } from "../useWritingAids";
import Example, { HiddenModel } from "./Example";
import { Act, Choice, Links, Said, Section, Steps, Why, type Icon } from "./parts";
import s from "./panel.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const sm = { size: iconSize.sm, "aria-hidden": true } as const;
export const AID_DOORS: Record<AssistAction, { name: string; tone: string; Icon: Icon }> = {
  ideas: { name: "Idées", tone: "var(--tint-flag-b)", Icon: HintIcon },
  outline: { name: "Plan", tone: "var(--tint-flag-a)", Icon: SequenceIcon },
  model_answer: { name: "Exemple", tone: "var(--skill-grammar)", Icon: ModelAnswerIcon },
  formulas: { name: "Formules", tone: "var(--skill-vocabulary)", Icon: PhrasesIcon },
};
const TITLES: Record<AssistAction, string> = { ideas: "Quoi dire ?", outline: "Dans quel ordre ?", model_answer: "Un texte réussi", formulas: "Avec quels mots ?" };
const LINES: Record<AssistAction, string> = {
  ideas: "Cinq pistes pour ce texte, chacune avec une phrase à adapter.",
  outline: "Votre texte partie par partie : l’objectif, un exemple et les mots pour relier.",
  model_answer: "Un texte réussi, avec ses parties, ses liens, ses mots et son style expliqués. À recopier aussi.",
  formulas: "Les phrases qui servent dans ce texte, quand les utiliser, et l’ordre à retenir.",
};
/** A new text for the same task, not the same one polished. */
const ANOTHER_EXAMPLE = "Écris un autre exemple pour la même consigne, au même niveau : d’autres idées, d’autres détails et d’autres tournures que dans le résultat précédent. N’en reprends aucune phrase, sauf les formules de politesse.";
const day = (value: string) => new Date(value).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const Ideas = ({ content }: { content: AssistContent }) => (
  <Steps name="Les idées" items={ideaCards(content).map((one, index) => ({
    title: one.title || `Piste ${index + 1}`,
    body: <><p><InteractiveText text={one.proposal} /></p>{one.example && <Said>{one.example}</Said>}{one.benefit && <Why name="Ce que cela apporte.">{one.benefit}</Why>}</>,
  }))} />
);
const Plan = ({ content }: { content: AssistContent }) => content.plan.length ? (
  <Steps name="Les étapes" numbered line items={content.plan.map((one) => ({
    title: one.title.replace(/^(?:étape\s*)?\d+\s*[:.)-]\s*/i, ""),
    body: <><p><InteractiveText text={one.guidance} /></p>{one.example && <Said>{one.example}</Said>}{one.connectors.length > 0 && <Links words={one.connectors} />}<Why name="Objectif." icon={FlagIcon}>{one.purpose}</Why></>,
  }))} />
) : <p className={`${s.read} ${s.whole}`}><InteractiveText text={content.content} /></p>;

const Slots = ({ text }: { text: string }) => <p className={s.phrase} lang="fr">{text.split(/(\[[^\]]+\])/).map((part, index) => part.startsWith("[") ? <mark key={index}>{part.slice(1, -1)}</mark> : <InteractiveText key={index} text={part} />)}</p>;
function Formulas({ content }: { content: AssistContent }) {
  const [recall, setRecall] = useState(false);
  const [seen, setSeen] = useState<number[]>([]);
  return (
    <>
      <Choice label="Façon d’apprendre" value={recall ? "recall" : "all"} onPick={(id) => { setRecall(id === "recall"); setSeen([]); }} items={[{ id: "all", name: "Voir" }, { id: "recall", name: "De mémoire" }]} />
      <Steps key={String(recall)} name="Les formules" items={[
        ...content.formulas.map((card, index) => ({
          title: card.label,
          body: recall && !seen.includes(index)
            ? <><p><InteractiveText text={card.usage} /></p><Act icon={<RevealIcon {...md} />} onClick={() => setSeen([...seen, index])}>Voir la phrase</Act></>
            : <><Slots text={card.template} /><Said>{card.example}</Said><Why name="Quand l’utiliser.">{card.usage}</Why>{card.caution && <Why name="À garder en tête." icon={WarningIcon}>{card.caution}</Why>}</>,
        })),
        ...content.structures.map((one) => ({ title: `L’ordre : ${one.title.charAt(0).toLocaleLowerCase("fr")}${one.title.slice(1)}`, body: <><p className={s.phrase}><InteractiveText text={one.mnemonic} /></p><ol className={s.order}>{one.steps.map((step) => <li key={step}><InteractiveText text={step} /></li>)}</ol></> })),
      ]} />
      <Why icon={InfoIcon}>{content.content}</Why>
    </>
  );
}

type Props = { id: AssistAction; aids: WritingAids; name: string; ready: boolean; text: string; hideModel: boolean; onCopy: (text: string) => void; onUse: (text: string) => void };
/** An aid that isn't there yet: the shape of what is coming. It moves while it is made, and says so when it fails. */
function Coming({ id, aids, ready }: Props) {
  const making = aids.making.includes(id), failed = aids.failed[id];
  const missing = AID_ACTIONS.filter((one) => !aids.version(one) && !aids.making.includes(one));
  const older = aids.all(id);
  const { Icon } = AID_DOORS[id];
  return (
    <Section title={TITLES[id]}>
      <p role={making ? "status" : failed ? "alert" : undefined}>{failed ? `${failed} Votre texte est gardé.` : making ? "En préparation. Continuez à écrire : l’aide apparaîtra ici." : LINES[id]}</p>
      <div className={s.shape} data-of={id === "model_answer" ? "example" : id} data-making={making || undefined} data-failed={!!failed || undefined} aria-hidden="true">
        {id === "model_answer" ? <><span>{[0, 1, 2, 3].map((one) => <u key={one} />)}</span><div>{[92, 100, 84, 96, 60, 100, 88, 72].map((width, index) => <b key={index} style={{ width: `${width}%`, "--i": index } as CSSProperties} />)}</div></>
          : (id === "outline" ? [0, 1, 2] : [0, 1, 2, 3, 4]).map((row) => <div key={row} style={{ "--i": row } as CSSProperties}><i>{id === "outline" ? row + 1 : <Icon {...sm} />}</i><span><b style={{ width: `${[72, 54, 64, 48, 58][row]}%` }} />{row === 0 && <><b /><b style={{ width: "82%" }} /></>}</span></div>)}
      </div>
      {!making && (
        <div className={s.line}>
          <Act disabled={!ready} icon={failed ? <RefreshIcon {...md} /> : <AiIcon {...md} />} onClick={() => void aids.make(id)}>{failed ? "Réessayer" : "Préparer"}</Act>
          {!failed && missing.length > 1 && <Act disabled={!ready} icon={<AiIcon {...md} />} onClick={() => missing.forEach((one) => void aids.make(one))}>{missing.length === 4 ? "Préparer les quatre" : `Préparer les ${missing.length} restantes`}</Act>}
        </div>
      )}
      {!making && <Why>{ready ? "Préparée une seule fois par votre IA, à partir de la consigne. Elle reste ensuite avec cet exercice." : "Choisissez un fournisseur IA pour commencer."}</Why>}
      {older.length > 0 && <div className={s.reuse}><h3>Aides gardées d’avant</h3><div className={s.line}>{older.map((item) => <Act key={item.id} icon={<HistoryIcon {...md} />} onClick={() => aids.pick(id, item.id)}>{day(item.createdAt)}</Act>)}</div></div>}
    </Section>
  );
}
export default function Aid(props: Props) {
  const { id, aids, ready, text, hideModel, onCopy, onUse } = props;
  const [more, setMore] = useState<"" | "again" | "saved">("");
  const [ask, setAsk] = useState("");
  const [told, setTold] = useState<"" | "copied" | "failed">("");
  const version = aids.version(id);
  if (!aids.loaded)
    return <Section title={TITLES[id]}>{aids.loadError ? <><p role="alert">{aids.loadError}</p><div className={s.line}><Act icon={<RefreshIcon {...md} />} onClick={aids.reload}>Réessayer</Act></div></> : <p role="status">Vos aides arrivent…</p>}</Section>;
  if (!version) return <Coming {...props} />;
  const content = version.result, kept = aids.all(id), making = aids.making.includes(id), failed = aids.failed[id];
  const open = (next: typeof more, close: () => void) => () => { close(); setMore(more === next ? "" : next); };
  const copy = () => void navigator.clipboard.writeText(assistCopyText(content)).then(() => setTold("copied"), () => setTold("failed"));
  const again = (refinement?: string) => { setMore(""); setAsk(""); void aids.make(id, { refinement }); };
  const shown: Record<AssistAction, () => ReactNode> = {
    ideas: () => <Ideas content={content} />,
    outline: () => <Plan content={content} />,
    model_answer: () => hideModel ? <HiddenModel /> : <Example content={content} onCopy={() => onCopy(content.content)} onUse={() => onUse(content.content)} />,
    formulas: () => <Formulas content={content} />,
  };
  return (
    <Section title={content.title.length < 38 ? content.title : TITLES[id]} menuName="Autre version, versions gardées, copier" menu={(close) => <>
      {id === "model_answer" && <MenuItem icon={<RefreshIcon {...md} />} disabled={making || !ready} onClick={() => { close(); again(ANOTHER_EXAMPLE); }}>Un autre exemple</MenuItem>}
      <MenuItem icon={<AiIcon {...md} />} onClick={open("again", close)}>Une autre version</MenuItem>
      <MenuItem icon={<HistoryIcon {...md} />} onClick={open("saved", close)}>Versions gardées</MenuItem>
      <MenuItem icon={<CopyIcon {...md} />} onClick={() => { close(); copy(); }}>Copier</MenuItem>
    </>}>
      {told && <p className={s.why} role="status">{told === "copied" ? <ConfirmIcon {...md} /> : <WarningIcon {...md} />}<span>{told === "copied" ? "Copié." : "Copie impossible. Sélectionnez le texte pour le copier."}</span></p>}
      {making && <Why icon={AiIcon}>Une autre version est en préparation. Celle-ci reste gardée.</Why>}
      {failed && <p className={s.why} role="alert"><WarningIcon {...md} /><span>{failed}</span></p>}
      {more === "again" && <div className={`${s.read} ${s.ask} motion-unfold`}><TextArea label="Que voulez-vous changer ? (facultatif)" rows={2} maxLength={500} placeholder="Plus simple, plus formel…" value={ask} onChange={(event) => setAsk(event.target.value)} /><Act icon={<AiIcon {...md} />} disabled={making || !ready} onClick={() => again(ask)}>Créer</Act><small>Les versions d’avant restent gardées.</small></div>}
      {more === "saved" && (
        <div className={`${s.reuse} motion-unfold`}>
          <Choice label="Versions gardées" value={version.id} onPick={(next) => { aids.pick(id, next); setTold(""); }} items={kept.map((item) => ({ id: item.id, name: day(item.createdAt) }))} />
          {version.sourceText && version.sourceText !== text && <small>Créée à partir d’un brouillon précédent. Elle reste telle quelle.</small>}
        </div>
      )}
      <div key={version.id} className={s.stack}>{shown[id]()}</div>
      {content.tips.length > 0 && <Why name="Conseils.">{content.tips.join(" ")}</Why>}
    </Section>
  );
}
