// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { DictionaryIcon, DisclosureIcon, GridViewIcon, ListIcon, TableIcon, iconSize } from "@/components/ui/icons";
import { setWordLooks, useWordLooks } from "@/lib/word-looks";
import type { View } from "./model";
import d from "./Display.module.css";
import s from "./Words.module.css";

type Choice = { id: string; label: string };
const ICONS: Record<string, typeof GridViewIcon> = { cards: GridViewIcon, book: DictionaryIcon, table: TableIcon, list: ListIcon };
/** What a choice looks like, drawn small. */
const Sketch = ({ kind }: { kind: string }) => <span className={d.sketch} data-kind={kind} aria-hidden="true">{Array.from({ length: { cards: 4, book: 4, table: 5, list: 4, plain: 4, tinted: 3 }[kind] ?? 4 }, (_, index) => <i key={index} />)}</span>;
function Row({ label, value, choices, onChange }: { label: string; value: string; choices: Choice[]; onChange: (id: string) => void }) {
  return (
    <div className={d.row} role="radiogroup" aria-label={label}>
      <h3>{label}</h3>
      <div>{choices.map((choice) => <SurfaceButton key={choice.id} role="radio" aria-checked={value === choice.id} onClick={() => onChange(choice.id)}><Sketch kind={choice.id} />{choice.label}</SurfaceButton>)}</div>
    </div>
  );
}
/** One button for how things are shown: it says the choice of the moment, and opens on small drawings. */
export function Display({ value, choices, onChange, children }: { value: string; choices: Choice[]; onChange: (id: string) => void; children?: React.ReactNode }) {
  const Icon = ICONS[value] ?? GridViewIcon;
  return (
    <Popover label="Affichage" trigger={(props) => <SurfaceButton {...props} className={s.tool}><Icon size={iconSize.md} />{choices.find((choice) => choice.id === value)?.label}<DisclosureIcon size={iconSize.sm} /></SurfaceButton>}>
      <div className={d.panel}><Row label="Affichage" value={value} choices={choices} onChange={onChange} />{children}</div>
    </Popover>
  );
}
const VIEWS: Choice[] = [{ id: "cards", label: "Cartes" }, { id: "book", label: "Livre" }, { id: "table", label: "Tableau" }];
/** The words, seen three ways, and the two cards. Remembered everywhere. */
export default function Views({ only, cards = true }: { only?: View[]; /** The words' own cards are shown: which of the two can be chosen. */ cards?: boolean }) {
  const { view, mini } = useWordLooks();
  const shown = only && !only.includes(view) ? only[0] : view;
  return (
    <Display value={shown} choices={VIEWS.filter(({ id }) => !only || only.includes(id as View))} onChange={(id) => setWordLooks({ view: id as View })}>
      {cards && shown === "cards" && <Row label="Style des cartes" value={mini === 2 ? "tinted" : "plain"} choices={[{ id: "plain", label: "Claire" }, { id: "tinted", label: "Fond rose" }]} onChange={(id) => setWordLooks({ mini: id === "tinted" ? 2 : 1 })} />}
    </Display>
  );
}
