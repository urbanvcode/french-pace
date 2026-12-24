// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { Confirmation } from "@/components/ui/Dialog";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useWordLooks } from "@/lib/word-looks";
import EssentialsQuiz from "../EssentialsQuiz";
import type { EssentialSession } from "../essentials-quiz";
import InteractiveText from "../InteractiveText";
import NeighborhoodMap from "../EssentialsMap";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import Popover, { MenuItem } from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, CloseIcon, ConfirmIcon, DisclosureIcon, EssentialsIcon, HintIcon, ListenIcon, LoadingIcon, NextIcon, PlayIcon, PreviousIcon, SearchIcon, essentialCategoryIcons, iconSize } from "@/components/ui/icons";
import { playFrenchAudio } from "@/lib/audioSettings";
import type { EssentialExample, EssentialTerm, EssentialTopic } from "@/lib/vocabulary-essentials";
import { English, Main } from "./Bits";
import Board, { Drawing } from "./Boards";
import { plain } from "./model";
import Views from "./Display";
import s from "./Words.module.css";
import m from "./Series.module.css";
import e from "./Essentials.module.css";

export type Topic = Omit<EssentialTopic, "drills"> & { drills: number; learned: string | null; score: string | null };
type Progress = { startedAt: string; lastOpenedAt: string; learnedAt: string | null; lastScore: number | null; lastQuestionCount: number | null; lastPracticeAt: string | null };
type Data = { topics: (Omit<EssentialTopic, "drills"> & { drillCount: number })[]; progress: Record<string, Progress>; activeSession: EssentialSession | null; otherRevisionActive: boolean };
const date = (value: string) => new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
const say = (text: string) => void playFrenchAudio(text, { source: { title: "Vocabulaire essentiel" } }).catch(() => {});
const inTopic = (topic: Topic, wanted: string) => !wanted || plain([topic.title, topic.summary, topic.categoryLabel, topic.lessonFrench, topic.lessonEnglish, ...(topic.searchTerms ?? []), ...topic.terms.flatMap((term) => [term.french, term.english]), ...topic.examples.flatMap((item) => [item.french, item.english])].join(" ")).includes(wanted);
const matches = (topic: Topic, wanted: string) => (wanted.length > 1 ? topic.terms.filter((term) => plain(`${term.french} ${term.english}`).includes(wanted)).slice(0, 3) : []);

/** What to remember, and the words in sentences: always beside the board. */
function Beside({ topic }: { topic: Topic }) {
  const { provider, ready } = useAIProvider();
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState<EssentialExample[] | null>(null);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");
  const shown = more ?? topic.examples;
  const words = topic.terms.map((term) => ({ french: term.french, english: term.english, cefrLevel: term.level }));
  const ask = async (pasted?: string) => {
    setBusy(true); setError("");
    try {
      const result = await post<{ prompt?: string; examples?: EssentialExample[] }>("/api/vocabulary/essentials", { action: "generateExamples", topicId: topic.id, provider, response: pasted, avoid: shown.map((item) => item.french) });
      if (result.prompt) setPrompt(result.prompt);
      else if (!result.examples?.length) throw new Error("Aucune phrase n’est arrivée. Réessayez.");
      else { setMore(result.examples); setPrompt(""); setResponse(""); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Les phrases n’ont pas pu être écrites."); } finally { setBusy(false); }
  };
  return (
    <aside className={e.beside}>
      <section>
        <h3>À retenir</h3>
        <p lang="fr"><French text={topic.lessonFrench} /></p>
        <English>{topic.lessonEnglish}</English>
      </section>
      <section className={e.tip}>
        <HintIcon size={iconSize.lg} aria-hidden="true" />
        <div><p lang="fr"><French text={topic.tipFrench} /></p><English>{topic.tipEnglish}</English></div>
      </section>
      <section>
        <header><h3>En situation</h3><SurfaceButton className={s.tool} disabled={busy || !ready} onClick={() => void ask()}>{busy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />}D’autres phrases</SurfaceButton></header>
        {prompt && <div className={e.manual}><ManualExchange prompt={prompt} response={response} setResponse={setResponse} /><SurfaceButton className={s.tool} disabled={busy || !response.trim()} onClick={() => void ask(response)}><AiIcon size={iconSize.md} />Utiliser ces phrases</SurfaceButton></div>}
        <ErrorMessage message={error} />
        {shown.map((item) => (
          <div key={item.french} className={m.bubble}>
            <div><p lang="fr"><InteractiveText text={item.french} keyWords={words} highlightKeyWords showKeywordLevelBadge={false} showNumberBadge={false} highlightNumbers={topic.category === "numbers"} /></p><English>{item.english}</English></div>
            <TooltipButton tooltip="Écouter" aria-label={`Écouter : ${item.french}`} className={s.mark} onClick={() => say(item.audio ?? item.french)}><ListenIcon size={iconSize.lg} /></TooltipButton>
          </div>
        ))}
      </section>
    </aside>
  );
}
type Practise = (source: "curated" | "ai", count: number) => void;
function Foot({ topic, busy, blocked, onLearned, onPractise }: { topic: Topic; busy: boolean; blocked: boolean; onLearned: () => void; onPractise: Practise }) {
  const { provider, ready } = useAIProvider();
  return (
    <footer className={s.foot}>
      <SurfaceButton className={s.tool} aria-pressed={!!topic.learned} onClick={onLearned}><i className={s.tick} data-on={!!topic.learned || undefined}><ConfirmIcon size={iconSize.md} /></i>{topic.learned ? "Appris" : "Marquer comme appris"}</SurfaceButton>
      <small role="status">{blocked ? <>Une autre séance est en cours. <a href="/flashcards">L’ouvrir</a></> : [topic.learned && `Le ${date(topic.learned)}`, topic.score].filter(Boolean).join(" · ")}</small>
      <Popover kind="menu" label="Questions avec l’IA" trigger={(props) => <SurfaceButton {...props} className={s.tool} disabled={busy || blocked || (!ready && provider !== "manual")}><AiIcon size={iconSize.md} />Questions avec l’IA<DisclosureIcon size={iconSize.sm} /></SurfaceButton>}>
        {(close) => [5, 10, 20].map((count) => <MenuItem key={count} icon={<PlayIcon size={iconSize.md} />} onClick={() => { close(); onPractise("ai", count); }}>{count} questions</MenuItem>)}
      </Popover>
      <Main disabled={busy || blocked} icon={busy ? <LoadingIcon size={iconSize.lg} className="motion-turn" /> : <PlayIcon size={iconSize.lg} />} onClick={() => onPractise("curated", 5)}>{busy ? "On prépare vos questions" : `M’entraîner, ${topic.drills} questions`}</Main>
    </footer>
  );
}
/** A topic: something to touch on the left, what to remember and sentences on the right. */
function Notion({ topic, first, ...foot }: { topic: Topic; first?: EssentialTerm } & Omit<Parameters<typeof Foot>[0], "topic">) {
  return (
    <>
      <div className={e.notion}><div><div className={e.boards}><Board topic={topic} first={first} />{topic.id === "espace-positions" && <NeighborhoodMap />}</div><Beside topic={topic} /></div></div>
      <Foot topic={topic} {...foot} />
    </>
  );
}
const about = (topic: Topic) => `${topic.level} · ${topic.terms.length} mots · ${topic.summary}`;

function Window({ topic, before, after, onOpen, onClose, children }: { topic: Topic; before?: Topic; after?: Topic; onOpen: (id: string) => void; onClose: () => void; children: ReactNode }) {
  const frame = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = frame.current; if (dialog && !dialog.open) { dialog.showModal(); dialog.focus(); } }, []);
  const Icon = essentialCategoryIcons[topic.category] ?? EssentialsIcon;
  return createPortal(
    <dialog ref={frame} tabIndex={-1} className={`${s.look} ${s.window} ${m.opened}`} aria-label={topic.title} onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); onClose(); }} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`${s.windowFrame} ${m.openedFrame}`}>
        <header>
          <i className={m.picture}><Icon size={iconSize.xl} /></i>
          <div><h2>{topic.title}</h2><p>{about(topic)}</p></div>
          <span>
            <TooltipButton className={s.mark} disabled={!before} tooltip={before ? `Avant : ${before.title}` : "C’est le premier"} aria-label="Repère précédent" onClick={() => before && onOpen(before.id)}><PreviousIcon size={iconSize.lg} /></TooltipButton>
            <TooltipButton className={s.mark} disabled={!after} tooltip={after ? `Après : ${after.title}` : "C’est le dernier"} aria-label="Repère suivant" onClick={() => after && onOpen(after.id)}><NextIcon size={iconSize.lg} /></TooltipButton>
            <TooltipButton className={`${s.mark} ${m.close}`} tooltip="Revenir aux repères" aria-label="Fermer" onClick={onClose}><CloseIcon size={iconSize.xl} /></TooltipButton>
          </span>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}
/** Repères: the first things to know, each with something to touch, two views, and its practice. */
export default function EssentialsScreen() {
  const params = useSearchParams();
  const { provider } = useAIProvider();
  const { view } = useWordLooks();
  const open = params.get("topic") ?? "";
  const [data, setData] = useState<Data | null>(null);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [session, setSession] = useState<EssentialSession | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async (resume = true) => {
    try {
      const answer = await fetch("/api/vocabulary/essentials", { cache: "no-store" });
      const result = await answer.json();
      if (!answer.ok) throw new Error(result.error || "Les repères n’ont pas pu être chargés.");
      setData(result);
      if (resume) setSession(result.activeSession);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Les repères n’ont pas pu être chargés."); }
  }, []);
  useEffect(() => void load(), [load]);
  const topics = useMemo<Topic[]>(() => (data?.topics ?? []).map(({ drillCount, ...topic }) => { const progress = data!.progress[topic.id]; return { ...topic, drills: drillCount, learned: progress?.learnedAt ?? null, score: progress?.lastScore != null ? `Dernier résultat : ${progress.lastScore} sur ${progress.lastQuestionCount ?? 0}` : null }; }), [data]);
  const wanted = plain(query.trim());
  const found = useMemo(() => topics.filter((topic) => (!level || topic.level === level || topic.terms.some((term) => term.level === level)) && inTopic(topic, wanted)), [topics, level, wanted]);
  const act = async <T,>(body: Record<string, unknown>, or: string) => { setError(""); try { return await post<T>("/api/vocabulary/essentials", body); } catch (cause) { setError(cause instanceof Error ? cause.message : or); return null; } };
  const keep = (id: string, progress: Progress) => setData((old) => old && { ...old, progress: { ...old.progress, [id]: progress } });
  const setOpen = async (id: string) => {
    const next = new URLSearchParams(window.location.search);
    if (id) next.set("topic", id); else next.delete("topic");
    window.history.pushState(null, "", `/vocabulary?${next}`);
    if (!id) return;
    const result = await act<{ progress: Progress }>({ action: "openTopic", topicId: id }, "Ce repère n’a pas pu s’ouvrir.");
    if (result) keep(id, result.progress);
  };
  const learn = async (topic: Topic) => {
    const result = await act<{ progress: Progress }>({ action: "markLearned", topicId: topic.id, learned: !topic.learned }, "Votre progression n’a pas pu être enregistrée.");
    if (result) keep(topic.id, result.progress);
  };
  const practise = async (topic: Topic, source: "curated" | "ai", count: number) => {
    setBusy(true);
    const result = await act<{ session?: EssentialSession }>({ action: "start", topicId: topic.id, source, count, provider }, "Les questions n’ont pas pu être préparées.");
    if (result?.session) { setSession(result.session); setData((old) => old && { ...old, activeSession: result.session! }); }
    setBusy(false);
  };
  const leave = async () => {
    if (!session || busy) return;
    setBusy(true);
    if (await act({ action: "close", sessionId: session.id }, "La séance n’a pas pu être fermée.")) { setSession(null); setLeaving(false); await load(false); }
    setBusy(false);
  };
  if (session)
    return (
      <section aria-label="Entraînement">
        {error && <ErrorMessage message={error} report="Vocabulary: essentials" />}
        <EssentialsQuiz key={session.id} session={session} onExit={() => setLeaving(true)} onFinished={() => void load(false)} onBack={() => { setSession(null); void load(false); }} />
        <Confirmation open={leaving} destructive onCancel={() => { if (!busy) setLeaving(false); }} onConfirm={() => void leave()} title="Fermer cette séance ?" description="Votre progression actuelle ne sera pas ajoutée à l’historique. Vous pourrez reprendre cette notion plus tard." cancelLabel="Continuer la séance" confirmLabel="Fermer sans historique" />
      </section>
    );
  const book = view === "book";
  const topic = topics.find((item) => item.id === open) ?? (book ? found[0] : undefined);
  const at = found.findIndex((item) => item.id === topic?.id);
  const active = data?.activeSession;
  const notion = topic && <Notion key={topic.id + wanted} topic={topic} first={matches(topic, wanted)[0]} busy={busy} blocked={!!data?.otherRevisionActive} onLearned={() => void learn(topic)} onPractise={(source, count) => void practise(topic, source, count)} />;
  const groups = [...new Set(found.map((item) => item.categoryLabel))].map((label) => ({ label, topics: found.filter((item) => item.categoryLabel === label) }));
  return (
    <>
      <div className={s.desk}>
        <form className={s.search} role="search" onSubmit={(event) => { event.preventDefault(); if (found[0]) void setOpen(found[0].id); }}>
          <label><SearchIcon size={iconSize.xl} aria-hidden="true" /><input type="search" value={query} aria-label="Chercher dans les repères" placeholder="Un mot ou un sujet : l’heure, les couleurs, spoon…" onChange={(event) => setQuery(event.target.value)} />{query && <SurfaceButton aria-label="Effacer la recherche" onClick={() => setQuery("")}><CloseIcon size={iconSize.md} /></SurfaceButton>}</label>
        </form>
        <div className={s.libraries}><b className={e.count}>{topics.filter((item) => item.learned).length ? `${topics.filter((item) => item.learned).length} appris sur ${topics.length}` : `${topics.length} repères à garder sous la main`}</b></div>
        <div className={s.tools} role="group" aria-label="Niveau">{["", "A1", "A2", "B1"].map((item) => <SurfaceButton key={item} className={s.tool} aria-pressed={level === item} onClick={() => setLevel(item)}>{item || "Tous les niveaux"}</SurfaceButton>)}<Views cards={false} only={["cards", "book"]} /></div>
      </div>
      {error && <ErrorMessage message={error} report="Vocabulary: essentials" />}
      {active && <SurfaceButton className={e.resume} onClick={() => setSession(active)}><i><PlayIcon size={iconSize.lg} /></i><span><b>Reprendre la séance</b><small>{active.meta.topicTitles?.[0]} · {active.questions.filter((question) => question.answer).length} sur {active.questionCount}</small></span></SurfaceButton>}
      {!data ? (error ? null : <span className={s.lines} role="status" aria-label="Les repères arrivent">{[70, 90, 54].map((width) => <i key={width} style={{ width: `${width}%` }} />)}</span>)
        : !found.length ? <div className={m.empty}><h3>Aucun repère pour « {query} »</h3><p>Essayez un autre mot, en français ou en anglais.</p></div>
        : book ? (
          <section className={`${s.book} ${e.book}`}>
            <aside className={s.index}><div>
              {groups.map((group) => (
                <section key={group.label}>
                  <h3 data-head>{group.label}</h3>
                  {group.topics.map((item) => <SurfaceButton key={item.id} className={s.lineA} aria-current={item.id === topic?.id || undefined} onClick={() => void setOpen(item.id)}><span><b>{item.title}</b>{wanted.length > 1 && matches(item, wanted).length > 0 && <i lang="fr">{matches(item, wanted).map((term) => term.french).join(", ")}</i>}</span>{item.learned ? <ConfirmIcon size={iconSize.md} aria-label="Appris" /> : <small>{item.level}</small>}</SurfaceButton>)}
                </section>
              ))}
            </div></aside>
            <div className={`${s.stage} ${e.stage}`}>{topic && <><header><h2>{topic.title}</h2><p>{about(topic)}</p></header>{notion}</>}</div>
          </section>
        ) : (
          <div className={e.tiles}>
            {found.map((item) => (
              <SurfaceButton key={item.id} className={e.tile} onClick={() => void setOpen(item.id)}>
                <span className={e.picture} aria-hidden="true"><Drawing topic={item} />{item.learned && <i className={s.tick} data-on><ConfirmIcon size={iconSize.md} /></i>}</span>
                <b>{item.title}</b>
                <small>{matches(item, wanted).length ? <span lang="fr">{matches(item, wanted).map((term) => term.french).join(", ")}</span> : `${item.level} · ${item.terms.length} mots`}</small>
              </SurfaceButton>
            ))}
          </div>
        )}
      {!book && topic && <Window key="window" topic={topic} before={found[at - 1]} after={at < 0 ? undefined : found[at + 1]} onOpen={(id) => void setOpen(id)} onClose={() => void setOpen("")}>{notion}</Window>}
    </>
  );
}
