// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import Popover, { MenuItem } from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  AiIcon, CloseIcon, ConfirmIcon, DeleteIcon, DownloadIcon, FavoriteIcon, FilterIcon, FrequencyIcon, GoIcon, ListIcon, MoreActionsIcon,
  PauseIcon, PlayIcon, RandomIcon, RefreshIcon, RestartIcon, SaveWordIcon, SearchIcon, SelectManyIcon, SelectedIcon, SeriesIcon, SortAscendingIcon, SortDescendingIcon, SortIcon, iconSize,
} from "@/components/ui/icons";
import { COLUMNS, DIFFICULTY, FREQUENT, SORTS, STATUS, near, type Library } from "./model";
import { Dots, English, Main, Tool } from "./Bits";
import Views from "./Display";
import { useCardUpdates, type UpdateScope } from "./useCardUpdates";
import type { Words } from "./useWords";
import { ErrorMessage, ManualExchange } from "@/components/ui";
import { serviceError } from "@/lib/service-error";
import s from "./Words.module.css";

export function Libraries({ w }: { w: Words }) {
  return (
    <div className={s.libraries} role="tablist" aria-label="Choisir une bibliothèque">
      {([["mine", "Mes mots", w.mine.length], ["frequent", "Mots fréquents", FREQUENT.length]] as [Library, string, number][]).map(([id, label, count]) => (
        <SurfaceButton key={id} role="tab" aria-selected={w.library === id} onClick={() => w.setLibrary(id)}>
          {label}
          <small>{count.toLocaleString("fr-FR")}</small>
        </SurfaceButton>
      ))}
    </div>
  );
}
const IDEAS = ["accueillir", "démarche", "pourtant", "se débrouiller"];
export function Search({ w }: { w: Words }) {
  return (
    <form className={s.search} role="search" onSubmit={(event) => { event.preventDefault(); if (w.query.trim()) void w.lookup(w.query.trim()); }}>
      <label>
        <SearchIcon size={iconSize.xl} aria-hidden="true" />
        <input type="search" maxLength={100} value={w.query} aria-label="Chercher un mot" placeholder="Un mot, en français ou en anglais" onChange={(event) => w.setQuery(event.target.value)} />
        {w.query && <SurfaceButton aria-label="Effacer la recherche" onClick={() => w.setQuery("")}><CloseIcon size={iconSize.md} /></SurfaceButton>}
      </label>
      {!w.query && (
        <div className={s.ideas}>
          {IDEAS.map((idea) => <SurfaceButton key={idea} onMouseDown={(event) => event.preventDefault()} onClick={() => w.setQuery(idea)}>{idea}</SurfaceButton>)}
        </div>
      )}
    </form>
  );
}

export function Sorting({ w }: { w: Words }) {
  const options = w.library === "mine" ? SORTS : [{ by: "date", down: true, label: "Plus fréquents" }, SORTS[2], SORTS[3]];
  const now = options.find((item) => item.by === w.sort.by && item.down === w.sort.down);
  return (
    <Popover kind="menu" align="start" label="Trier" trigger={(props) => <SurfaceButton {...props} className={s.tool}><SortIcon size={iconSize.md} />{now?.label ?? `Par ${COLUMNS.find((c) => c.by === w.sort.by)?.label.toLowerCase()}`}</SurfaceButton>}>
      {(close) => options.map((item) => (
        <MenuItem key={item.label} icon={item === now ? <SelectedIcon size={iconSize.md} /> : <SortIcon size={iconSize.md} />} onClick={() => { w.setSort({ by: item.by, down: item.down }); close(); }}>{item.label}</MenuItem>
      ))}
    </Popover>
  );
}
export function Tools({ w }: { w: Words }) {
  const mine = w.library === "mine";
  return (
    <div className={s.tools}>
      <Tool icon={<FilterIcon size={iconSize.md} />} aria-expanded={w.panel?.kind === "filters"} onClick={() => w.setPanel(w.panel?.kind === "filters" ? null : { kind: "filters" })}>Filtrer{w.active > 0 && <b>{w.active}</b>}</Tool>
      <Sorting w={w} />
      <Views only={mine ? undefined : ["cards", "book"]} />
      {mine && <Tool icon={<SelectManyIcon size={iconSize.md} />} aria-pressed={w.picking} onClick={() => w.setPicking(!w.picking)}>Choisir</Tool>}
      <Popover kind="menu" label="Outils" trigger={(props) => <SurfaceButton {...props} className={s.tool}><MoreActionsIcon size={iconSize.md} />Outils</SurfaceButton>}>
        {(close) => (
          <>
            <MenuItem icon={<RandomIcon size={iconSize.md} />} disabled={!w.mine.length} onClick={() => { close(); w.setLibrary("mine"); w.show(w.mine[Math.floor(Math.random() * w.mine.length)].id); }}>Un de mes mots au hasard</MenuItem>
            <MenuItem icon={<AiIcon size={iconSize.md} />} disabled={!w.ready} onClick={() => { close(); void w.discover(); }}>Découvrir un nouveau mot</MenuItem>
            <MenuItem icon={<RefreshIcon size={iconSize.md} />} onClick={() => { close(); w.setPanel({ kind: "update", scope: {} }); }}>Mettre les fiches à jour</MenuItem>
            <MenuItem icon={<DownloadIcon size={iconSize.md} />} onClick={() => { close(); window.location.assign("/api/anki"); }}>Exporter pour Anki</MenuItem>
          </>
        )}
      </Popover>
    </div>
  );
}
export function Applied({ w }: { w: Words }) {
  const chosen = w.groups.flatMap((group) => group.options.filter((option) => w.filters[group.id]?.includes(option.id)).map((option) => ({ group, option })));
  if (!chosen.length) return null;
  return (
    <div className={s.applied} role="group" aria-label="Filtres actifs">
      {chosen.map(({ group, option }) => <SurfaceButton key={group.id + option.id} aria-label={`Retirer le filtre : ${option.label}`} onClick={() => w.toggle(group.id, option.id)}>{option.label}<CloseIcon size={iconSize.sm} /></SurfaceButton>)}
      <SurfaceButton onClick={w.clear}>Tout effacer</SurfaceButton>
    </div>
  );
}
const many = (count: number, one: string) => `${count.toLocaleString("fr-FR")} ${one}${count > 1 ? "s" : ""}`;

function FiltersPanel({ w }: { w: Words }) {
  return (
    <>
      <div className={s.panelBody}>
        <h2>Quels mots voulez-vous voir ?</h2>
        {w.groups.map((group) => (
          <div key={group.id} className={s.filterRow} role="group" aria-label={group.label}>
            <h3>{group.label}</h3>
            <div>
              {group.options.map((option) => (
                <SurfaceButton key={option.id} aria-pressed={!!w.filters[group.id]?.includes(option.id)} disabled={!option.count} onClick={() => w.toggle(group.id, option.id, group.one)}>
                  {option.label}
                  {option.note && <em>{option.note}</em>}
                  <small>{option.count}</small>
                </SurfaceButton>
              ))}
            </div>
          </div>
        ))}
      </div>
      <footer className={s.foot}>
        <Tool icon={<CloseIcon size={iconSize.md} />} disabled={!w.active} onClick={w.clear}>Tout effacer</Tool>
        <Main onClick={() => w.setPanel(null)} disabled={!w.found.length}>{w.found.length ? `Voir ${many(w.found.length, "mot")}` : "Aucun mot"}</Main>
      </footer>
    </>
  );
}

/** Redoing the cards with AI: all the old ones, or those of one series or list. */
export function UpdatePanel({ w, scope }: { w: Words; scope: UpdateScope }) {
  const u = useCardUpdates(scope);
  const { job, busy } = u;
  const total = job && (busy || !job.ready) ? job.total : u.scoped ? w.mine.length : (u.waiting ?? 0);
  const over = !!job?.ready && !busy && u.done > 0;
  const time = `${Math.floor(u.seconds / 60)} min ${String(u.seconds % 60).padStart(2, "0")} s`;
  return (
    <>
      <div className={s.panelBody}>
        <h2 lang={busy && job?.currentWord ? "fr" : undefined}>{busy ? job?.currentWord || "On prépare la liste" : over ? "Vos fiches sont à jour" : job && !job.ready ? "Il reste des fiches à faire" : u.waiting === null ? "Un instant" : total ? `${many(total, "fiche")} à ${u.scoped ? "refaire" : "compléter"}` : "Toutes vos fiches sont à jour"}</h2>
        <p>{job && (busy || u.done > 0) ? `${u.done} sur ${job.total} · ${job.completed} mises à jour, ${job.skipped} ignorées, ${job.failed} à réessayer · ${time}` : "Exemples, famille, synonymes et antonymes sont ajoutés avec l’IA. Vos progrès et vos notes ne changent pas."}</p>
        {job && (busy || !job.ready) && <div className={s.bar}><i style={{ width: `${(u.done / Math.max(1, job.total)) * 100}%` }} /></div>}
        {busy && <p role="status">{u.pausing ? "Pause dès que ce mot est fini" : `${job?.currentStage || "Préparation du contenu"}${job?.totalCurrentFamilies ? ` · famille ${job.currentFamilies || 0} sur ${job.totalCurrentFamilies}` : ""}`}</p>}
        {!!job?.failed && !busy && job.failures?.map((entry, index) => <p key={index}><b lang="fr">{entry.word || "Une fiche"}</b> : {serviceError(entry.error)}</p>)}
        {job?.prompt && !busy && <ManualExchange prompt={job.prompt} response={u.response} setResponse={u.setResponse} />}
        <ErrorMessage message={u.error} report="Vocabulary: card updates" />
      </div>
      <footer className={s.foot}>
        <Tool icon={<CloseIcon size={iconSize.md} />} onClick={w.closePanel}>Fermer</Tool>
        {!!job?.failed && !busy && <Tool icon={<RestartIcon size={iconSize.md} />} onClick={() => void u.start(true)}>Réessayer {many(job.failed, "fiche")}</Tool>}
        {busy ? <Main icon={<PauseIcon size={iconSize.lg} />} disabled={u.pausing} onClick={u.pause}>Pause après ce mot</Main>
          : <Main icon={<PlayIcon size={iconSize.lg} />} disabled={!u.ready || (!u.waiting && (!job || job.ready)) || (!!job?.prompt && !u.response.trim())} onClick={() => void u.start()}>{job && !job.ready ? (job.prompt ? "Valider et continuer" : "Reprendre") : u.scoped ? "Refaire ces fiches" : "Commencer"}</Main>}
      </footer>
    </>
  );
}
/** What opens above the words: the filters. */
export function PanelView({ w }: { w: Words }) {
  if (w.panel?.kind === "filters") return <FiltersPanel w={w} />;
  return null;
}
/** What to do with the words that are ticked. */
export function Picked({ w }: { w: Words }) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const ids = [...w.picked];
  const none = !ids.length;
  const say = (count: number) => { if (count) w.setMessage(`${many(count, "fiche")} mise${count > 1 ? "s" : ""} à jour.`); };
  const done = (what: Parameters<Words["change"]>[1]) => void w.change(ids, what).then(say);
  return (
    <div className={s.picked} role="group" aria-label="Mots choisis">
      <strong>{none ? "Touchez les mots à choisir" : many(ids.length, "mot") + (ids.length > 1 ? " choisis" : " choisi")}</strong>
      <Tool icon={<SelectManyIcon size={iconSize.md} />} onClick={() => w.pickAll(w.found.map((word) => word.id))}>Tous ({w.found.length})</Tool>
      <Menu label="Progression" none={none} icon={<ConfirmIcon size={iconSize.md} />} options={STATUS} onChoose={(status) => done({ status })} />
      <Menu label="Difficulté" none={none} icon={<FrequencyIcon size={iconSize.md} />} options={DIFFICULTY} onChoose={(difficulty) => done({ difficulty })} />
      <Menu label="Favoris" none={none} icon={<FavoriteIcon size={iconSize.md} />} options={[{ id: "1", label: "Ajouter aux favoris" }, { id: "", label: "Retirer des favoris" }]} onChoose={(id) => done({ favorite: !!id })} />
{w.lists.length > 0 && <Menu label="Liste" none={none} icon={<ListIcon size={iconSize.md} />} options={w.lists.filter((list) => list.id !== w.listId).map((list) => ({ id: list.id, label: `Ajouter à ${list.name}` }))} onChoose={(id) => void w.putInList(ids, id, true).then(say)} />}
      {w.listId && <Tool icon={<CloseIcon size={iconSize.md} />} disabled={none} onClick={() => void w.putInList(ids, w.listId!, false).then(say)}>Sortir de la liste</Tool>}
      <Tool icon={<DeleteIcon size={iconSize.md} />} disabled={none} onClick={async () => { if (await confirm({ title: "Retirer ces mots ?", message: `${many(ids.length, "mot")} de votre collection. La fiche et l’historique de révision sont conservés.`, confirmLabel: "Retirer de ma collection", destructive: true })) void w.remove(ids).then(say); }}>Retirer du dictionnaire</Tool>
      <Tool icon={<CloseIcon size={iconSize.md} />} onClick={() => w.setPicking(false)}>Terminer</Tool>
      {w.message && <span role="status">{w.message}</span>}
      {confirmDialog}
    </div>
  );
}
function Menu({ label, icon, options, none, onChoose }: { label: string; icon: ReactNode; options: { id: string; label: string }[]; none: boolean; onChoose: (id: string) => void }) {
  return (
    <Popover kind="menu" align="start" label={label} trigger={(props) => <SurfaceButton {...props} disabled={none} className={s.tool}>{icon}{label}</SurfaceButton>}>
      {(close) => options.map((option) => <MenuItem key={option.id} icon={icon} onClick={() => { close(); onChoose(option.id); }}>{option.label}</MenuItem>)}
    </Popover>
  );
}
/** Nothing found: close words, the other library, and the full lookup. */
export function Nothing({ w }: { w: Words }) {
  const close = w.query ? near(w.query, w.all) : [];
  return (
    <div className={s.nothing}>
      <h2>{w.query ? `« ${w.query} » n’est pas ${w.library === "mine" ? "dans vos mots" : "dans cette liste"}` : w.all.length ? "Aucun mot avec ces filtres" : "Vos mots arriveront ici"}</h2>
      {close.length > 0 && <div className={s.near}><h3>Vouliez-vous dire…</h3>{close.map((word) => <SurfaceButton key={word.id} onClick={() => w.setQuery(word.french)}><b lang="fr">{word.french}</b><English>{word.english}</English></SurfaceButton>)}</div>}
      <div className={s.tools}>
        {w.active > 0 && <Tool icon={<CloseIcon size={iconSize.md} />} onClick={w.clear}>Tout effacer</Tool>}
        {w.library === "mine" && <Tool icon={<FrequencyIcon size={iconSize.md} />} onClick={() => w.setLibrary("frequent")}>Voir les mots fréquents</Tool>}
        <SurfaceButton className={s.tool} href="/vocabulary?mode=daily"><SeriesIcon size={iconSize.md} />Créer une série</SurfaceButton>
      </div>
    </div>
  );
}
/** After the results: the same word among the frequent ones, and the full lookup. */
export function Beyond({ w }: { w: Words }) {
  if (w.query.trim().length < 2) return null;
  return (
    <div className={s.beyond}>
      {w.elsewhere.length > 0 && <h3>Pas encore dans vos mots</h3>}
      {w.elsewhere.map((word) => <SurfaceButton key={word.id} disabled={w.adding === word.id} onClick={() => void w.add(word)}><b lang="fr">{word.french}</b><English>{word.english}</English><span><SaveWordIcon size={iconSize.md} />Ajouter</span></SurfaceButton>)}
      <SurfaceButton disabled={!w.ready} onClick={() => void w.lookup(w.query.trim())}><SearchIcon size={iconSize.md} /><b>Chercher « {w.query.trim()} »</b><GoIcon size={iconSize.md} /></SurfaceButton>
    </div>
  );
}
export function Table({ w }: { w: Words }) {
  return (
    <div className={s.table} role="region" aria-label="Tableau des mots" tabIndex={0} onScroll={(event) => { const at = event.currentTarget; if (at.scrollTop + at.clientHeight > at.scrollHeight - 500) w.more(); }}>
      <table>
        <thead><tr>{w.picking && <th />}{COLUMNS.map((column) => <th key={column.by} aria-sort={w.sort.by === column.by ? (w.sort.down ? "descending" : "ascending") : "none"}><SurfaceButton onClick={() => w.setSort({ by: column.by, down: w.sort.by === column.by && !w.sort.down })}>{column.label}{w.sort.by === column.by && (w.sort.down ? <SortDescendingIcon size={iconSize.sm} /> : <SortAscendingIcon size={iconSize.sm} />)}</SurfaceButton></th>)}</tr></thead>
        <tbody>
          {w.found.slice(0, w.limit).map((word) => (
            <tr key={word.id} data-picked={w.picked.has(word.id) || undefined} onClick={() => (w.picking ? w.pick(word.id) : w.show(word.id))}>
              {w.picking && <td><input type="checkbox" readOnly checked={w.picked.has(word.id)} aria-label={`Choisir ${word.french}`} /></td>}
              <td lang="fr"><b>{word.french}</b></td><td lang="en"><i>{word.english}</i></td><td>{word.kind}</td><td>{word.level}</td><td><Dots word={word} /></td>
              <td>{word.date && new Date(word.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</td>
              <td><SurfaceButton aria-label={`Favori : ${word.french}`} aria-pressed={word.favorite} onClick={(event) => { event.stopPropagation(); void w.change([word.id], { favorite: !word.favorite }); }}><FavoriteIcon size={iconSize.md} fill={word.favorite ? "currentColor" : "none"} /></SurfaceButton></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export const Sources = () => (
  <p className={s.sources}>
    Sources : <a href="https://www.linguafolks.com/articles/most-common-words/fr/5000" target="_blank" rel="noreferrer">linguafolks</a> (rang et sens anglais, CC BY-SA 4.0) et <a href="https://lexique.org/databases/Lexique383/" target="_blank" rel="noreferrer">Lexique 3.83</a> (catégories, CC BY-SA 4.0).
  </p>
);
