// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import SearchField from "@/components/ui/SearchField";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import { openProblemReport } from "@/components/ui/ProblemReport";
import { PLACE_ICONS } from "./space-icons";
import { BackIcon, CloseIcon, GuideIcon, HelpIcon, IdeaIcon, ProblemReportIcon, SupportIcon, VideoIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { helpPage } from "@/lib/help-content";
import { ideaUrl } from "@/lib/feature-request";
import { openWelcome, startTour } from "@/lib/onboarding";
import { SUPPORT_URL } from "@/lib/support";
import appPackage from "../../../package.json";
import { FAMILIES, FamilyDrawing, Lang, inFamily } from "./families";
import { ANSWERS, Film, FirstSteps, Poster, Questions, Results, Words } from "./rooms";
import About, { VersionMark, useVersion, words } from "./HelpVersion";
import { TourStart } from "@/components/onboarding/Tour";
import { useHelpLang } from "./help-lang";
import s from "./Help.module.css";

/* The film leads until it has been watched or put away; after that it waits in « Bien commencer ». */
const SEEN = "frenchprep:aide-film";
export type Room = "day" | "skills" | "words" | "app" | "questions" | "fix" | "film" | "terms" | "about" | "tour";
/** Each room has its address, so the back button and a link both lead there. */
const ADDRESS: Partial<Record<Room, string>> = { questions: "/aide/questions", fix: "/aide/depannage", terms: "/aide/glossaire" };
const addressOf = (room: string | null) => (room ? (ADDRESS[room as Room] ?? `/aide?room=${room}`) : "/aide");
const RED = { "--tone": "var(--tint-flag-b)" } as CSSProperties;
const BLUE = { "--tone": "var(--tint-flag-a)" } as CSSProperties;

function Door({ name, line, tone, onClick, children }: { name: string; line: string; tone: CSSProperties; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <SurfaceButton className={s.door} style={tone} onClick={onClick}>
        {children}
        <b>{name}</b>
        <small>{line}</small>
      </SurfaceButton>
    </li>
  );
}

/** One screen: you ask, or you take one of eight doors. A door's room takes the place of the doors. */
export default function HelpHome({ room = null, news = [] }: { room?: Room | null; news?: string[] }) {
  const [lang, setLang] = useHelpLang();
  const router = useRouter();
  const version = useVersion();
  const setRoom = (next: string | null) => router.push(addressOf(next));
  const [query, setQuery] = useState("");
  const [film, setFilm] = useState<"new" | "playing" | "seen">("seen");
  useEffect(() => {
    if (!localStorage.getItem(SEEN)) setFilm("new");
  }, []);
  const seen = () => {
    localStorage.setItem(SEEN, "1");
    setFilm("seen");
  };
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const asking = query.trim().length > 1;
  const ideas = ["save-word", "missed", "time", "keep-studying"].map((id) => ANSWERS.find((item) => item.id === id)).filter((item) => !!item);
  const family = FAMILIES.find((item) => item.id === room);
  const rooms = [
    ...FAMILIES.map((item) => ({ id: item.id, name: item.name[lang], Icon: PLACE_ICONS[inFamily(item.id)[0].mark] ?? GuideIcon })),
    { id: "questions", name: x("Questions", "Questions"), Icon: HelpIcon },
    { id: "film", name: x("Commencer", "Starting"), Icon: VideoIcon },
    { id: "terms", name: x("Mots et touches", "Words and keys"), Icon: WordIcon },
  ];
  const title: Record<string, string> = { questions: x("Vos questions", "Your questions"), fix: x("Dépannage", "Troubleshooting"), film: x("Pour bien commencer", "A good start"), terms: x("Les mots et les touches", "The words and the keys"), about: x("À propos", "About") };

  if (room === "tour")
    return (
      <div className={s.page} lang={lang} data-help-room="tour">
        <TourStart lang={lang} onLang={setLang} onStart={startTour} onBack={() => setRoom(null)} />
      </div>
    );
  if (room && !asking)
    return (
      <div className={`${s.page} ${s.stack}`} lang={lang} data-help-room={room}>
        <header className={`${s.card} ${s.roomHead}`}>
          <div>
            <ControlButton variant="icon" size="row" tooltip={x("Toute l’aide", "All help")} onClick={() => setRoom(null)}>
              <BackIcon size={iconSize.md} aria-hidden="true" />
            </ControlButton>
            <h1>{family ? family.name[lang] : title[room]}</h1>
            <Lang lang={lang} onLang={setLang} />
            <SearchField className={s.small} label={x("Chercher dans l’aide", "Search help")} placeholder={x("Rechercher…", "Search…")} value={query} onChange={(event) => setQuery(event.target.value)} data-help-search />
          </div>
          <Tabs<string> size="row" label={x("L’aide", "Help")} value={room === "fix" ? "questions" : room} onChange={setRoom} items={rooms.map(({ id, name, Icon }) => ({ id, label: name, icon: <Icon size={iconSize.md} aria-hidden="true" /> }))} />
        </header>
        <div className={s.room} key={room}>
          {family && (
            <ul className={`${s.wall} ${s.tight}`}>
              {inFamily(room).map((guide) => (
                <Poster key={guide.slug} guide={guide} lang={lang} />
              ))}
            </ul>
          )}
          {(room === "questions" || room === "fix") && <Questions key={room} lang={lang} fixing={room === "fix"} />}
          {room === "film" && (
            <div className={s.stack}>
              <FirstSteps lang={lang} />
              <ul className={s.doors} data-two>
                <Door name={x("Revoir l’accueil", "See the welcome again")} line={x("Votre niveau, votre but, votre allure", "Your level, your goal, your look")} tone={RED} onClick={openWelcome}>
                  <svg className={s.drawing} viewBox="0 0 240 110" aria-hidden="true">
                    <path data-soft d="M30 8h120a18 18 0 0 1 18 18v26a18 18 0 0 1-18 18H70L48 90V70H30a18 18 0 0 1-18-18V26A18 18 0 0 1 30 8Z" />
                    <rect x={36} y={32} width={96} height={14} rx={7} />
                    <circle cx={204} cy={78} r={24} />
                  </svg>
                </Door>
                <Door name={helpPage.tourTitle[lang]} line={x("Une minute, dans l’application", "One minute, in the app")} tone={BLUE} onClick={() => setRoom("tour")}>
                  <svg className={s.drawing} viewBox="0 0 240 110" aria-hidden="true">
                    <path data-line d="M20 86C60 86 52 30 96 30S140 84 176 72 210 34 222 24" />
                    <circle cx={20} cy={86} r={11} />
                    <circle data-soft cx={96} cy={30} r={13} />
                    <circle data-soft cx={160} cy={76} r={13} />
                    <circle cx={222} cy={24} r={16} />
                  </svg>
                </Door>
              </ul>
              <Film lang={lang} onSeen={seen} />
            </div>
          )}
          {room === "terms" && <Words lang={lang} />}
          {room === "about" && <About lang={lang} version={version} news={news} />}
        </div>
      </div>
    );
  return (
    <div className={`${s.page} ${s.stack}`} lang={lang} data-help-room="home">
      <div className={s.opening} data-film={asking ? "seen" : film}>
      <header className={`${s.card} ${s.ask}`}>
        <Lang lang={lang} onLang={setLang} />
        <h1>{x("Que cherchez-vous ?", "What are you looking for?")}</h1>
        <SearchField className={s.big} autoFocus={!!room} label={x("Chercher dans l’aide", "Search help")} placeholder={x("Une question, un mot…", "A question, a word…")} value={query} onChange={(event) => setQuery(event.target.value)} data-help-search />
        {asking ? (
          <Results key={query} query={query} lang={lang} />
        ) : (
          <div className={s.chips}>
            {ideas.map((idea) => (
              <Chip key={idea.id} onClick={() => setQuery(idea.q[lang])}>
                {idea.q[lang]}
              </Chip>
            ))}
          </div>
        )}
      </header>
        {film !== "seen" && !asking && (
          <div className={s.premiere}>
            <Film lang={lang} onPlay={() => setFilm("playing")} onSeen={seen} />
            <ControlButton variant="icon" tooltip={x("Ranger le film", "Put the film away")} onClick={seen}>
              <CloseIcon size={iconSize.md} aria-hidden="true" />
            </ControlButton>
          </div>
        )}
      </div>
      {!asking && (
        <>
          <ul className={s.doors}>
            {FAMILIES.map((item) => (
              <Door key={item.id} name={item.name[lang]} line={item.line[lang]} tone={item.id === "words" ? RED : BLUE} onClick={() => setRoom(item.id)}>
                <FamilyDrawing id={item.id} />
              </Door>
            ))}
            <Door name={x("Vos questions", "Your questions")} line={x(`${ANSWERS.length} réponses, par sujet`, `${ANSWERS.length} answers, by subject`)} tone={RED} onClick={() => setRoom("questions")}>
              <svg className={s.drawing} viewBox="0 0 240 110" aria-hidden="true">
                <path data-soft d="M28 6h108a18 18 0 0 1 18 18v22a18 18 0 0 1-18 18H64L44 80V64H28a18 18 0 0 1-18-18V24A18 18 0 0 1 28 6Z" />
                <rect x={32} y={28} width={84} height={12} rx={6} />
                <path d="M124 50h88a16 16 0 0 1 16 16v14a16 16 0 0 1-16 16h-4v12l-16-12h-68a16 16 0 0 1-16-16V66a16 16 0 0 1 16-16Z" />
              </svg>
            </Door>
            <Door name={x("Bien commencer", "A good start")} line={x("Trois premiers pas, et le film", "Three first steps, and the film")} tone={BLUE} onClick={() => setRoom("film")}>
              <svg className={s.drawing} viewBox="0 0 240 110" aria-hidden="true">
                <rect data-soft x={10} y={6} width={150} height={98} rx={20} />
                <path d="M72 34c0-6 6-9 11-6l36 21c5 3 5 9 0 12L83 82c-5 3-11 0-11-6Z" />
              </svg>
            </Door>
            <Door name={helpPage.tourTitle[lang]} line={x("Une minute, dans l’application", "One minute, in the app")} tone={RED} onClick={() => setRoom("tour")}>
              <svg className={s.drawing} viewBox="0 0 240 110" aria-hidden="true">
                <path data-line d="M20 86C60 86 52 30 96 30S140 84 176 72 210 34 222 24" />
                <circle cx={20} cy={86} r={11} />
                <circle data-soft cx={96} cy={30} r={13} />
                <circle data-soft cx={160} cy={76} r={13} />
                <circle cx={222} cy={24} r={16} />
              </svg>
            </Door>
            <Door name={x("Mots et touches", "Words and keys")} line={x("Ce que veut dire un terme, les raccourcis", "What a term means, the shortcuts")} tone={BLUE} onClick={() => setRoom("terms")}>
              <svg className={s.drawing} viewBox="0 0 240 110" aria-hidden="true">
                <rect data-soft x={10} y={6} width={62} height={48} rx={14} />
                <rect x={82} y={6} width={62} height={48} rx={14} />
                <rect data-soft x={154} y={6} width={62} height={48} rx={14} />
                <rect data-soft x={10} y={62} width={134} height={42} rx={14} />
                <rect x={154} y={62} width={62} height={42} rx={14} />
              </svg>
            </Door>
          </ul>
          <ul className={`${s.card} ${s.last}`}>
            {[
              { name: x("Un problème ?", "A problem?"), Icon: ProblemReportIcon, go: { onClick: () => openProblemReport(), "data-report-problem": "" } },
              { name: x("Une idée ?", "An idea?"), Icon: IdeaIcon, go: { href: ideaUrl(appPackage.version), target: "_blank", rel: "noreferrer", "data-suggest-idea": "" } },
              { name: x("Un café ?", "A coffee?"), Icon: SupportIcon, go: { href: SUPPORT_URL, target: "_blank", rel: "noreferrer" } },
            ].map(({ name, Icon, go }) => (
              <li key={name}>
                <SurfaceButton {...go}>
                  <i>
                    <Icon size={iconSize.lg} aria-hidden="true" />
                  </i>
                  {name}
                </SurfaceButton>
              </li>
            ))}
            <li>
              <SurfaceButton href={addressOf("about")} data-help-version={version.state}>
                <VersionMark state={version.state} />
                <span>
                  {words(version.state, version.latest, lang)[0]}
                  <small>{words(version.state, version.latest, lang)[1]}</small>
                </span>
              </SurfaceButton>
            </li>
          </ul>
        </>
      )}
    </div>
  );
}
