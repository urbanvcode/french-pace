// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Popover from "@/components/ui/Popover";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { ConcealIcon, ConfirmIcon, DisclosureIcon, ListenIcon, NextIcon, PreviousIcon, RevealIcon, iconSize } from "@/components/ui/icons";
import { buildVisibleConjugations } from "@/lib/word-card-data";
import { conjugationEnding } from "@/lib/conjugation-ending";
import { COMMON_FRENCH_CONNECTORS, CONNECTOR_CATEGORY_LABELS, normalizeForSearch } from "@/lib/connectors";
import type { WordDetails } from "@/lib/vocabulary";
import { key, type Word } from "./model";
import { Tool } from "./Bits";
import type { TabProps } from "./FichePages";
import s from "./Words.module.css";
import t from "./FichePages.module.css";
import g from "./FicheGrammar.module.css";

type Table = ReturnType<typeof buildVisibleConjugations>[number];
type Form = Table["forms"][number];
type Voice = Pick<TabProps, "say" | "speaking">;
const MOODS = [["indicatif", "Indicatif"], ["subjonctif", "Subjonctif"], ["conditionnel", "Conditionnel"], ["impératif", "Impératif"], ["formes", "Formes"], ["constructions", "Constructions"]] as const;
const PERSONS: [string, string, string][] = [["je", "1re personne", "singulier"], ["tu", "2e personne", "singulier"], ["il/elle/on", "3e personne", "singulier"], ["nous", "1re personne", "pluriel"], ["vous", "2e personne", "pluriel"], ["ils/elles", "3e personne", "pluriel"]];
const SHORT: Record<string, string> = { "il/elle/on": "il, elle", "ils/elles": "ils, elles" };
const nameOf = (label: string) => label.replace(/ · (?:littéraire|être en train de)$/, "");
/** What a tense is for, in a few words. */
const PURPOSE: [RegExp, string][] = [
  [/^présent$/i, "maintenant, une habitude"], [/^imparfait$/i, "un décor, une habitude passée"], [/^passé composé$/i, "une action finie"], [/^plus-que-parfait$/i, "avant un autre moment du passé"],
  [/^futur simple$/i, "plus tard"], [/^futur antérieur$/i, "déjà fait, plus tard"], [/^passé simple/i, "le récit écrit"], [/^passé antérieur/i, "le récit écrit, juste avant"],
  [/^subjonctif présent$/i, "après « il faut que »"], [/^subjonctif passé$/i, "après « que », déjà fait"], [/^subjonctif/i, "la langue littéraire"], [/^conditionnel présent$/i, "la politesse, un souhait"], [/^conditionnel passé/i, "un regret"],
  [/^impératif présent$/i, "un ordre, un conseil"], [/^impératif passé$/i, "à faire avant un moment"], [/^futur proche$/i, "bientôt"], [/^futur proche dans/i, "bientôt, vu du passé"], [/^passé récent$/i, "à l’instant"], [/^passé récent dans/i, "à l’instant, vu du passé"], [/^présent continu/i, "en ce moment même"], [/^imparfait progressif/i, "au même moment, avant"],
];
const purposeOf = (table: Table) => PURPOSE.find(([name]) => name.test(nameOf(table.label)))?.[1] ?? "";
const spoken = (form: Form) => [form.pronoun === "je" && /^[aeiouyàâéèêëîïôûœ]/i.test(form.form) ? "j’" : form.pronoun.replace("il/elle/on", "il").replace("ils/elles", "ils"), form.form].filter(Boolean).join(" ").replace("’ ", "’");

function useTables(details: WordDetails) {
  return useMemo(() => {
    const built = buildVisibleConjugations(details).map((table) => {
      if (table.kind !== "simple" || table.forms.length >= 6) return table;
      const forms = PERSONS.flatMap(([pronoun, person, number]) => { const known = table.forms.find((form) => form.pronoun === pronoun); const entry = details.inflections.find((item) => [table.mood, table.tense, person, number].every((feature) => item.features.includes(feature))); return known ? [known] : entry ? [{ pronoun, form: entry.form }] : []; });
      return forms.length > table.forms.length ? { ...table, forms } : table;
    });
    return MOODS.flatMap(([mood]) => built.filter((table) => table.mood === mood));
  }, [details]);
}
/** A form, its ending in colour, or hidden until it is asked for. */
function Ending({ form, table, covered }: { form: Form; table: Table; covered?: boolean }) {
  const { stem, ending } = conjugationEnding(form.form, form.pronoun, table.tense, table.mood, table.kind);
  return <>{stem}<em data-hidden={(covered && !!ending) || undefined}>{ending}</em></>;
}
function rest(details: WordDetails, placed: Set<string>) {
  const all = new Map<string, Set<string>>();
  for (const entry of details.inflections) { const features = all.get(entry.form) ?? new Set<string>(); entry.features.forEach((feature) => features.add(feature)); all.set(entry.form, features); }
  const list = [...all].map(([form, features]) => ({ form, features: [...features] }));
  return { total: list.length, left: list.filter((entry) => !placed.has(entry.form.trim().toLocaleLowerCase("fr"))) };
}
function OtherForms({ details, placed, open }: { details: WordDetails; placed: Set<string>; open: TabProps["open"] }) {
  const { total, left } = rest(details, placed);
  if (!left.length) return null;
  return (
    <Popover label="Autres formes" trigger={(props) => <SurfaceButton {...props} className={s.tool}>{left.length} autre{left.length > 1 ? "s" : ""} forme{left.length > 1 ? "s" : ""}<DisclosureIcon size={iconSize.sm} /></SurfaceButton>}>
      <div className={t.others}><p>{total - left.length} formes sur {total} sont déjà rangées. Voici celles que le lexique ne sait pas placer.</p>{left.slice(0, 40).map((entry) => <SurfaceButton key={entry.form} onClick={() => void open(entry.form)}><b lang="fr">{entry.form}</b><small>{entry.features.join(", ")}</small></SurfaceButton>)}</div>
    </Popover>
  );
}
const placedIn = (tables: Table[]) => new Set(tables.flatMap((table) => table.forms.map((form) => form.form.replace(/^en\s+/i, "").trim().toLocaleLowerCase("fr"))));

/* ---- 1 · four tenses side by side ---- */
const SETS: [string, RegExp[]][] = [
  ["L’essentiel", [/^présent$/i, /^passé composé$/i, /^imparfait$/i, /^futur simple$/i]],
  ["Avant, après", [/^plus-que-parfait$/i, /^futur antérieur$/i, /^passé simple/i, /^passé antérieur/i]],
  ["Subjonctif", [/^subjonctif présent/i, /^subjonctif passé/i, /^subjonctif imparfait/i, /^subjonctif plus/i]],
  ["Conditionnel", [/^conditionnel/i]],
  ["Bientôt, à l’instant", [/^futur proche/i, /^passé récent/i]],
  ["En train de", [/^présent continu/i, /^imparfait progressif/i]],
  ["Ordres et formes", [/^impératif/i, /./]],
];
function useSets(tables: Table[]) {
  return useMemo(() => {
    const free = [...tables];
    return SETS.map(([label, rules]) => ({ label, tables: rules.flatMap((rule) => { const found = free.filter((table) => rule.test(nameOf(table.label))); found.forEach((table) => free.splice(free.indexOf(table), 1)); return found; }) })).filter((set) => set.tables.length);
  }, [tables]);
}
function Grid({ details, say, speaking, open }: TabProps) {
  const tables = useTables(details);
  const sets = useSets(tables);
  const [at, setAt] = useState(0);
  const [test, setTest] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const now = sets[Math.min(at, sets.length - 1)];
  if (!now) return <div className={t.wait}><p>Cette fiche n’a pas encore de conjugaison.</p></div>;
  const personal = now.tables.filter((table) => table.kind !== "non_personnel");
  const loose = now.tables.filter((table) => table.kind === "non_personnel");
  const rows = PERSONS.map(([pronoun]) => pronoun).filter((pronoun) => personal.some((table) => table.forms.some((form) => form.pronoun === pronoun)));
  // Orders have no written pronoun: their forms go by position.
  const byPlace = !rows.length ? Math.max(0, ...personal.map((table) => table.forms.length)) : 0;
  const cell = (table: Table, form?: Form) => {
    if (!form) return <td key={table.label}>–</td>;
    const id = `${table.label}:${form.form}:${form.pronoun}`;
    const said = spoken(form);
    return <td key={table.label} data-on={speaking === said || undefined}><SurfaceButton lang="fr" aria-label={test && !seen.has(id) ? "Montrer la terminaison" : `Écouter : ${said}`} onClick={() => { setSeen(new Set(seen).add(id)); say(said); }}><Ending form={form} table={table} covered={test && !seen.has(id)} /></SurfaceButton></td>;
  };
  return (
    <>
      <div className={g.sets}>
        <div role="radiogroup" aria-label="Temps">{sets.map((set, index) => <SurfaceButton key={set.label} role="radio" aria-checked={index === at} onClick={() => { setAt(index); setSeen(new Set()); }}>{set.label}</SurfaceButton>)}</div>
        <OtherForms details={details} placed={placedIn(tables)} open={open} />
        <Tool icon={test ? <RevealIcon size={iconSize.md} /> : <ConcealIcon size={iconSize.md} />} aria-pressed={test} onClick={() => { setTest(!test); setSeen(new Set()); }}>{test ? "Tout montrer" : "Me tester"}</Tool>
      </div>
      <div className={g.sheet} key={at}>
        <table data-columns={personal.length}>
          <thead><tr>{rows.length > 0 && <th aria-label="Personne" />}{personal.map((table) => { const whole = table.forms.map(spoken).join(", "); return <th key={table.label} title={table.note}><SurfaceButton aria-label={`Écouter : ${nameOf(table.label)}`} onClick={() => say(whole)}><b>{nameOf(table.label)}{speaking === whole ? <SoundBars /> : <ListenIcon size={iconSize.sm} aria-hidden="true" />}</b><small>{purposeOf(table)}</small></SurfaceButton></th>; })}</tr></thead>
          <tbody>
            {rows.map((pronoun) => <tr key={pronoun}><th scope="row" lang="fr">{SHORT[pronoun] ?? pronoun}</th>{personal.map((table) => cell(table, table.forms.find((form) => form.pronoun === pronoun)))}</tr>)}
            {Array.from({ length: byPlace }, (_, index) => <tr key={index}>{personal.map((table) => cell(table, table.forms[index]))}</tr>)}
          </tbody>
        </table>
        {loose.map((table) => <dl key={table.label} className={g.loose}>{table.forms.map((form, index) => <div key={index}><dt>{form.pronoun || "forme"}</dt><dd><SurfaceButton lang="fr" onClick={() => say(form.form)}><Ending form={form} table={table} /></SurfaceButton></dd></div>)}</dl>)}
      </div>
    </>
  );
}

/* ---- a card for each tense, four on the table ---- */
function Cards({ details, say, speaking, open }: TabProps) {
  const tables = useTables(details);
  const sets = useSets(tables);
  const [at, setAt] = useState(0);
  const [test, setTest] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const now = sets[Math.min(at, sets.length - 1)];
  if (!now) return <div className={t.wait}><p>Cette fiche n’a pas encore de conjugaison.</p></div>;
  const move = (by: number) => { setAt(at + by); setSeen(new Set()); };
  return (
    <>
      <header className={g.deal}>
        <TooltipButton tooltip={sets[at - 1]?.label ?? "Début"} aria-label="Cartes précédentes" className={s.mark} disabled={!at} onClick={() => move(-1)}><PreviousIcon size={iconSize.lg} /></TooltipButton>
        <h4>{now.label}</h4>
        <TooltipButton tooltip={sets[at + 1]?.label ?? "Fin"} aria-label="Cartes suivantes" className={s.mark} disabled={at === sets.length - 1} onClick={() => move(1)}><NextIcon size={iconSize.lg} /></TooltipButton>
        <span role="radiogroup" aria-label="Groupes de temps">{sets.map((set, index) => <TooltipButton key={set.label} tooltip={set.label} role="radio" aria-checked={index === at} aria-label={set.label} onClick={() => move(index - at)}><i /></TooltipButton>)}</span>
        <OtherForms details={details} placed={placedIn(tables)} open={open} />
        <Tool icon={test ? <RevealIcon size={iconSize.md} /> : <ConcealIcon size={iconSize.md} />} aria-pressed={test} onClick={() => { setTest(!test); setSeen(new Set()); }}>{test ? "Tout montrer" : "Me tester"}</Tool>
      </header>
      <div className={g.cards} key={at} data-count={now.tables.length}>
        {now.tables.map((table, index) => {
          const whole = table.forms.map(spoken).join(", ");
          return (
            <section key={table.label} data-long={table.forms.length > 6 || undefined} style={{ "--n": index } as CSSProperties}>
              <SurfaceButton aria-label={`Écouter : ${nameOf(table.label)}`} title={table.note} onClick={() => say(whole)}><b>{nameOf(table.label)}</b>{speaking === whole ? <SoundBars /> : <ListenIcon size={iconSize.md} aria-hidden="true" />}<small>{purposeOf(table)}</small></SurfaceButton>
              <ul>{table.forms.map((form, place) => { const id = `${table.label}${place}`; const said = spoken(form); const covered = test && !seen.has(id); return <li key={place}><SurfaceButton lang="fr" aria-label={covered ? "Montrer la terminaison" : `Écouter : ${said}`} onClick={() => { setSeen(new Set(seen).add(id)); say(said); }}><span>{said.slice(0, said.length - form.form.length)}</span><b><Ending form={form} table={table} covered={covered} /></b></SurfaceButton></li>; })}</ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
function TensePicker({ tables, now, label, onPick, large = false }: { tables: Table[]; now: Table; label: string; onPick: (table: Table) => void; large?: boolean }) {
  if (!tables.length) return null;
  return (
    <Popover label="Choisir un temps" align="start" trigger={(props) => <SurfaceButton {...props} className={large ? g.slot : s.tool}>{label}<DisclosureIcon size={large ? iconSize.lg : iconSize.sm} /></SurfaceButton>}>
      {(close) => <div className={g.menu}>{MOODS.map(([mood, title]) => { const list = tables.filter((table) => table.mood === mood); return list.length > 0 && <section key={mood}><h5>{title}</h5>{list.map((table) => <SurfaceButton key={table.label} aria-current={table === now || undefined} onClick={() => { onPick(table); close(); }}>{nameOf(table.label)}{table === now && <ConfirmIcon size={iconSize.sm} />}</SurfaceButton>)}</section>; })}</div>}
    </Popover>
  );
}

/* ---- 3 · a phrase to compose ---- */
function Compose({ word, details, say, speaking, open }: TabProps) {
  const tables = useTables(details);
  const [name, setName] = useState("");
  const [person, setPerson] = useState(3);
  const now = tables.find((table) => table.label === name) ?? tables.find((table) => /^présent$/i.test(table.label)) ?? tables[0];
  if (!now) return <div className={t.wait}><p>Cette fiche n’a pas encore de conjugaison.</p></div>;
  const at = tables.indexOf(now);
  const form = now.forms[Math.min(person, now.forms.length - 1)];
  const said = spoken(form);
  const people = now.forms.every((item) => item.pronoun);
  return (
    <>
      <div className={g.compose}>
        <p>« {word.french} »{people && <> avec <PersonPicker table={now} value={now.forms.indexOf(form)} onPick={setPerson} /></>}, <TensePicker large tables={tables} now={now} label={nameOf(now.label).toLocaleLowerCase("fr")} onPick={(table) => setName(table.label)} /></p>
        <div>
          <SurfaceButton lang="fr" className={g.huge} aria-label={`Écouter : ${said}`} style={{ "--ch": said.length } as CSSProperties} onClick={() => say(said)}>{said.slice(0, said.length - form.form.length)}<Ending form={form} table={now} /></SurfaceButton>
          {speaking === said && <SoundBars />}
        </div>
        <p className={g.purpose}>{purposeOf(now)}</p>
      </div>
      <div className={g.strip}>
        <TooltipButton tooltip={tables[at - 1] ? nameOf(tables[at - 1].label) : "Premier temps"} aria-label="Temps précédent" className={s.mark} disabled={!at} onClick={() => setName(tables[at - 1].label)}><PreviousIcon size={iconSize.lg} /></TooltipButton>
        <div role="radiogroup" aria-label="Personne" data-many={now.forms.length > 6 || undefined}>{now.forms.map((item, index) => <SurfaceButton key={index} role="radio" aria-checked={item === form} lang="fr" onClick={() => { setPerson(index); say(spoken(item)); }}><small>{SHORT[item.pronoun] ?? item.pronoun}</small><b><Ending form={item} table={now} /></b></SurfaceButton>)}</div>
        <TooltipButton tooltip={tables[at + 1] ? nameOf(tables[at + 1].label) : "Dernier temps"} aria-label="Temps suivant" className={s.mark} disabled={at >= tables.length - 1} onClick={() => setName(tables[at + 1].label)}><NextIcon size={iconSize.lg} /></TooltipButton>
      </div>
      <footer className={t.under}><OtherForms details={details} placed={placedIn(tables)} open={open} /></footer>
    </>
  );
}
function PersonPicker({ table, value, onPick }: { table: Table; value: number; onPick: (index: number) => void }) {
  return (
    <Popover label="Choisir la personne" align="start" trigger={(props) => <SurfaceButton {...props} className={g.slot}>{SHORT[table.forms[value]?.pronoun] ?? table.forms[value]?.pronoun}<DisclosureIcon size={iconSize.lg} /></SurfaceButton>}>
      {(close) => <div className={g.menu}><section>{table.forms.map((form, index) => <SurfaceButton key={index} aria-current={index === value || undefined} onClick={() => { onPick(index); close(); }}>{SHORT[form.pronoun] ?? form.pronoun}{index === value && <ConfirmIcon size={iconSize.sm} />}</SurfaceButton>)}</section></div>}
    </Popover>
  );
}

/* ---- words that are not verbs: the word in use, one and several ---- */
type Pair = { one: string; many?: string; label: string };
/** The word after the small words it goes with. Nothing is written where an h leaves a doubt. */
function nounRows(word: Word, details: WordDetails): Pair[] {
  const bare = (value: string) => value.replace(/^(?:une? |des |les? |la |l[’'])/i, "");
  const one = bare(word.french);
  const many = details.plural ? bare(details.plural) : "";
  const vowel = /^[aeiouyàâéèêëîïôûœ]/i.test(one);
  const h = /^h/i.test(one);
  const rows: Pair[] = [];
  const add = (label: string, before: string, after: string) => rows.push({ label, one: `${before} ${one}`, many: many ? `${after} ${many}` : undefined });
  if (details.gender === "masculin et féminin") { add("au masculin", "un", "des"); add("au féminin", "une", "des"); return rows; }
  const her = details.gender === "féminin";
  add("en général", her ? "une" : "un", "des");
  if (her || !h) add("celui-là", her ? "cette" : vowel ? "cet" : "ce", "ces");
  if (!h) add("à moi", her && !vowel ? "ma" : "mon", "mes");
  return rows.map((row) => (row.label === "celui-là" && her ? { ...row, label: "celle-là" } : row));
}
function useForms(word: Word, details: WordDetails) {
  return useMemo(() => {
    const slot = (...features: string[]) => details.inflections.find((entry) => features.every((feature) => entry.features.includes(feature)))?.form;
    const adjective = word.kind === "adjectif" ? ([["masculin", "il est", "ils sont"], ["féminin", "elle est", "elles sont"]] as const).flatMap(([gender, one, many]) => { const single = slot(gender, "singulier"); const plural = slot(gender, "pluriel"); return single ? [{ label: gender, one: `${one} ${single}`, many: plural && `${many} ${plural}`, forms: [single, plural] }] : []; }) : [];
    const words = adjective.flatMap((row) => row.forms).filter((form): form is string => !!form);
    let stem = 0;
    while (words.length > 1 && words.every((form) => form[stem] && form[stem] === words[0][stem])) stem += 1;
    return { rows: word.kind === "nom" ? nounRows(word, details) : adjective, stem: words[0]?.slice(0, stem) ?? "", variants: word.kind === "adverbe" ? [...new Set(details.inflections.map((entry) => entry.form))].filter((form) => key(form) !== key(word.french)).slice(0, 4) : [] };
  }, [word, details]);
}
const Agree = ({ value, stem }: { value: string; stem: string }) => { const at = stem ? value.lastIndexOf(stem) : -1; return at < 0 ? <>{value}</> : <>{value.slice(0, at + stem.length)}<em>{value.slice(at + stem.length)}</em></>; };
function Role({ layout, word, details, text }: TabProps) {
  const connector = COMMON_FRENCH_CONNECTORS.find((entry) => normalizeForSearch(entry.connector) === normalizeForSearch(word.french));
  return (
    <div className={g.role} data-cards={layout === 2 || undefined}>
      {(word.kind === "connecteur" || connector) && <section><h4>{connector ? CONNECTOR_CATEGORY_LABELS[connector.category] : "Un connecteur"}{connector && <small>{connector.register}</small>}</h4><p lang="fr">{connector?.explanation ?? `« ${word.french} » relie des mots ou des idées. Son rôle dépend de la phrase.`}</p></section>}
      <section><h4>Comment l’employer</h4><p lang="fr">{text(details.grammarFrench || "La fiche ne donne pas encore d’explication.")}</p></section>
    </div>
  );
}
function Plain(props: TabProps) {
  const { layout, word, details, say, speaking, open } = props;
  const { rows, stem, variants } = useForms(word, details);
  const [many, setMany] = useState(false);
  const [row, setRow] = useState(0);
  const title = word.kind === "nom" ? (details.gender === "sans objet" ? "Un nom" : `Un nom ${details.gender}`) : word.kind === "adjectif" ? "Un adjectif : il suit le nom" : word.kind === "adverbe" ? "Un adverbe : il ne change jamais" : "";
  const placed = new Set(rows.flatMap((item) => [item.one, item.many ?? ""]).map((form) => form.split(" ").at(-1)!.toLocaleLowerCase("fr")));
  const press = (value: string) => <SurfaceButton lang="fr" aria-label={`Écouter : ${value}`} onClick={() => say(value)}><Agree value={value} stem={stem} />{speaking === value && <SoundBars />}</SurfaceButton>;
  const chosen = rows[Math.min(row, rows.length - 1)];
  const said = chosen ? (many && chosen.many) || chosen.one : word.french;
  const single = !rows.length && word.kind === "adverbe";
  return (
    <>
      {rows.length > 0 && layout === 3 && (
        <div className={g.sheet} data-low>
          <table data-columns="2">
            <thead><tr><th aria-label="Emploi" /><th><b>Un seul</b></th><th><b>Plusieurs</b></th></tr></thead>
            <tbody>{rows.map((item) => <tr key={item.label}><th scope="row">{item.label}</th><td>{press(item.one)}</td><td>{item.many ? press(item.many) : "–"}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {rows.length > 0 && layout === 2 && (
        <div className={g.cards} data-count="2">
          {(["Un seul", "Plusieurs"] as const).map((label, index) => rows.some((item) => !index || item.many) && <section key={label} data-few><h4>{label}</h4><ul>{rows.map((item) => { const value = index ? item.many : item.one; return value && <li key={item.label}><SurfaceButton lang="fr" aria-label={`Écouter : ${value}`} onClick={() => say(value)}><b><Agree value={value} stem={stem} /></b><small>{item.label}</small></SurfaceButton></li>; })}</ul></section>)}
        </div>
      )}
      {(single || (layout === 1 && chosen)) && (
        <div className={g.compose}>
          {chosen ? <p>« {word.french} », <span className={g.flip} role="radiogroup" aria-label="Nombre">{["un seul", "plusieurs"].map((label, index) => <SurfaceButton key={label} role="radio" aria-checked={many === !!index} disabled={!!index && !chosen.many} onClick={() => setMany(!!index)}>{label}</SurfaceButton>)}</span></p> : <p>{title}</p>}
          <div><SurfaceButton lang="fr" className={g.huge} style={{ "--ch": said.length } as CSSProperties} aria-label={`Écouter : ${said}`} onClick={() => say(said)}><Agree value={said} stem={stem} /></SurfaceButton>{speaking === said && <SoundBars />}</div>
          {rows.length > 1 && <span className={g.flip} role="radiogroup" aria-label="Emploi">{rows.map((item, index) => <SurfaceButton key={item.label} role="radio" aria-checked={row === index} onClick={() => setRow(index)}>{item.label}</SurfaceButton>)}</span>}
          {variants.length > 0 && <p className={g.purpose}>On trouve aussi : {variants.join(", ")}</p>}
        </div>
      )}
      <Role {...props} />
      <footer className={t.under}>{title && <small>{title}</small>}{rows.length > 0 && <OtherForms details={details} placed={placed} open={open} />}</footer>
    </>
  );
}
/** Côte à côte composes one phrase, En cartes deals a card per tense, Classique sets them in a table. */
export default function Grammar(props: TabProps) {
  const verb = props.word.kind === "verbe" || props.details.partOfSpeech === "verbe";
  const Page = !verb ? Plain : props.layout === 1 ? Compose : props.layout === 2 ? Cards : Grid;
  return <div className={t.page}><Page {...props} /></div>;
}
