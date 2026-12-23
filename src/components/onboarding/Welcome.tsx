// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Brand from "@/components/ui/Brand";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TextField from "@/components/ui/TextField";
import Toggle from "@/components/ui/Toggle";
import { Tiles } from "@/components/create/CreateFlow";
import GuideScene from "@/components/help/GuideScene";
import { BackIcon, CloseIcon, ConnectionIcon, CorrectIcon, NextIcon, PlannerIcon, PlayIcon, TourIcon, iconSize } from "@/components/ui/icons";
import { welcome, type HelpLang } from "@/lib/help-content";
import { PLAN_DEFAULT, PLAN_DRAFT_KEY, PLAN_MINUTES, readPlanDraft, type PlanDraft } from "@/lib/plan-draft";
import { useLearnerProfile } from "@/components/shelf/use-learner-profile";
import { getLearningPreferences, saveLearningPreferences, DEFAULT_LEARNING_PREFERENCES, type LearningPreferencesValue } from "@/components/settings/LearningPreferences";
import { readMenuKind, saveMenuKind, type MenuKind } from "@/lib/menu-layout";
import { playSound } from "@/lib/sound-effects";
import type { ThemeChoice } from "@/lib/theme-boot";
import { setThemeChoice, useThemeChoice } from "@/lib/theme-switch";
import { LanguageSwitch } from "./LanguageSwitch";
import s from "./Welcome.module.css";

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const GOALS = ["daily", "tcf", "tef", "delf_b1", "delf_b2"];
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const STEPS = ["hello", "level", "goal", "time", "look", "help", "ai", "ready"] as const;
const long = (minutes: number) => (minutes < 60 ? `${minutes} min` : minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60}` : `${minutes / 60} h`);

type Provider = { id: string; configured: boolean };
/** Which accounts each answer stands for, to say whether it is already connected. */
const ACCOUNTS: Record<string, string[]> = { codex: ["codex-cli"], google: ["gemini-cli"], key: ["gemini", "anthropic", "openai", "openrouter"], none: [] };
type Address = "feminine" | "masculine" | "unset";
const ADDRESS_ENDPOINT = "/api/settings/learner-address";

/**
 * The welcome: one large question at a time, and beside it a picture that answers as you choose.
 * Every answer is kept at once, in the setting it stands for; the plan's own wait for Planifier.
 */
export default function Welcome({ lang, onLang, onClose, onTour }: { lang: HelpLang; onLang: (lang: HelpLang) => void; onClose: () => void; onTour: () => void }) {
  const [step, setStep] = useState(0);
  const { saved, save } = useLearnerProfile();
  const [name, setName] = useState("");
  useEffect(() => setName(saved.name), [saved.name]);
  const keepName = () => {
    if (name.trim() !== saved.name) void save({ ...saved, name: name.trim() });
  };
  const [prefs, setPrefs] = useState<LearningPreferencesValue>(DEFAULT_LEARNING_PREFERENCES);
  const prefer = (patch: Partial<LearningPreferencesValue>) => setPrefs(saveLearningPreferences(patch));
  const [plan, setPlan] = useState<PlanDraft>(PLAN_DEFAULT);
  const planned = (patch: Partial<PlanDraft>) => {
    const next = { ...plan, ...patch };
    setPlan(next);
    localStorage.setItem(PLAN_DRAFT_KEY, JSON.stringify(next));
  };
  const theme = useThemeChoice();
  const [menu, setMenu] = useState<MenuKind>("full");
  const [address, setAddress] = useState<Address>("unset");
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    setPrefs(getLearningPreferences());
    setPlan(readPlanDraft() ?? PLAN_DEFAULT);
    setMenu(readMenuKind());
    const read = (url: string) => fetch(url, { cache: "no-store" }).then((reply) => (reply.ok ? reply.json() : null)).catch(() => null);
    void read(ADDRESS_ENDPOINT).then((reply: { address: Address | null } | null) => here && setAddress(reply?.address ?? "unset"));
    void read("/api/providers").then((reply: Provider[] | null) => here && setProviders(reply ?? []));
    return () => {
      here = false;
    };
  }, []);
  const chooseAddress = (next: Address) => {
    const before = address;
    setAddress(next);
    fetch(ADDRESS_ENDPOINT, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: next === "unset" ? null : next }) })
      .then((reply) => reply.ok || setAddress(before))
      .catch(() => setAddress(before));
  };
  const level = prefs.defaultLevel;
  const goal = plan.track === "exam" ? plan.examType : "daily";
  const { minutes, weekdays: days } = plan;
  const { translationHints: hints, audioAutoplay: audio } = prefs;
  const connected = (id: string) => !!providers?.some((one) => one.configured && ACCOUNTS[id].includes(one.id));
  const ai = picked ?? Object.keys(ACCOUNTS).find(connected) ?? "codex";
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const kind = STEPS[step];
  const root = useRef<HTMLDivElement>(null);
  const closing = useRef(onClose);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const node = root.current;
    node?.showPopover();
    // The page behind can't be reached until the welcome closes.
    const behind = [...document.body.children].filter((one): one is HTMLElement => one instanceof HTMLElement && one !== node && !one.inert);
    behind.forEach((one) => (one.inert = true));
    const from = document.activeElement as HTMLElement | null;
    title.current?.focus();
    return () => {
      behind.forEach((one) => (one.inert = false));
      node?.hidePopover();
      from?.focus();
    };
  }, []);
  // Its own sounds: a chime as it opens, a soft tick on each new step.
  const chimed = useRef(false);
  useEffect(() => {
    if (step) {
      title.current?.focus();
      playSound("step");
    } else if (!chimed.current) playSound("welcome");
    chimed.current = true;
  }, [step]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && closing.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const close = () => {
    keepName();
    onClose();
  };
  useEffect(() => {
    closing.current = close;
  });
  const goalName: Record<string, string> = { daily: x("Progresser", "Improve"), tcf: "TCF Canada", tef: "TEF Canada", delf_b1: "DELF B1", delf_b2: "DELF B2" };
  const note = welcome.levelNotes[lang][LEVELS.indexOf(level)];
  const hello = name.trim() ? `${x("Bonjour", "Hello")} ${name.trim()}` : x("Bonjour !", "Hello!");
  const delighted = address === "feminine" ? "ravie" : address === "masculine" ? "ravi" : "ravi(e)";
  const week = long(minutes * days.length);

  const asks: Record<(typeof STEPS)[number], { title: string; line: string; answers: ReactNode; picture: ReactNode }> = {
    hello: {
      title: x("Comment vous appelez-vous ?", "What’s your name?"),
      line: x("Bienvenue dans FrenchPace, un espace à vous pour apprendre le français, de A1 à C2.", "Welcome to FrenchPace, a space of your own to learn French, from A1 to C2."),
      answers: (
        <>
          <TextField label={x("Votre prénom (facultatif)", "Your first name (optional)")} value={name} maxLength={40} autoComplete="given-name" onChange={(event) => setName(event.target.value)} onBlur={keepName} onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // The field leaves with the step, so it never gets to blur.
            keepName();
            setStep(1);
          }} hint={x("Il reste sur votre ordinateur.", "It stays on your computer.")} data-welcome-name />
          <LanguageSwitch lang={lang} onChange={onLang} />
          <p className={s.note}>{x("Gratuit pour un usage personnel. Vos données restent chez vous.", "Free for personal use. Your data stays with you.")}</p>
        </>
      ),
      picture: (
        <div className={s.hello}>
          <Brand />
          <b key={hello}>{hello}</b>
        </div>
      ),
    },
    level: {
      title: x("Où en êtes-vous ?", "Where are you now?"),
      line: x("Dans le doute, prenez le plus simple : il se change à tout moment.", "If in doubt, take the easier one: you can change it any time."),
      answers: <Tiles label={x("Votre niveau", "Your level")} items={LEVELS.map((id, index) => ({ id, name: id, hint: welcome.levelNotes[lang][index] }))} chosen={(id) => id === level} onPick={(id) => prefer({ defaultLevel: id as LearningPreferencesValue["defaultLevel"] })} />,
      picture: (
        <div className={s.stairs}>
          {LEVELS.map((id, index) => (
            <i key={id} data-on={index <= LEVELS.indexOf(level) || undefined} style={{ "--h": index + 1 } as CSSProperties}>
              {id === level && <b>{id}</b>}
            </i>
          ))}
        </div>
      ),
    },
    goal: {
      title: x("Que visez-vous ?", "What are you aiming for?"),
      line: x("Vos activités s’en approchent un peu chaque jour.", "Your activities get a little closer to it each day."),
      answers: (
        <Tiles
          label={x("Votre but", "Your goal")}
          items={GOALS.map((id) => ({ id, name: goalName[id], hint: id === "daily" ? x("À l’aise au quotidien", "At ease day to day") : x("Des entraînements au format", "Practice in its format") }))}
          chosen={(id) => id === goal}
          onPick={(id) => planned(id === "daily" ? { track: "learning" } : { track: "exam", examType: id })}
        />
      ),
      picture: (
        <div className={s.road}>
          <svg className={s.drawing} viewBox="0 0 240 200" aria-hidden="true">
            <path data-line d="M30 176C120 176 40 104 120 104S200 60 200 34" />
            <circle data-soft cx={30} cy={176} r={16} />
            <circle data-soft cx={96} cy={112} r={9} />
            <circle data-soft cx={160} cy={96} r={9} />
            <circle cx={200} cy={34} r={22} />
          </svg>
          <b key={goal}>{goalName[goal]}</b>
          <span>{level}</span>
        </div>
      ),
    },
    time: {
      title: x("Combien de temps par jour ?", "How much time a day?"),
      line: x("Mieux vaut peu et souvent. Un jour manqué se rattrape.", "Little and often is best. A missed day can be caught up."),
      answers: (
        <>
          <Tiles label={x("Par jour", "A day")} items={PLAN_MINUTES.map((value) => ({ id: String(value), name: long(value) }))} chosen={(id) => Number(id) === minutes} onPick={(id) => planned({ minutes: Number(id) })} />
          <div className={s.days} role="group" aria-label={x("Vos jours", "Your days")}>
            {DAYS.map((day, index) => (
              <ControlButton key={day} variant="icon" size="row" aria-pressed={days.includes(day)} tooltip={welcome.weekdayNames[lang][index]} aria-label={welcome.weekdayNames[lang][index]} onClick={() => planned({ weekdays: days.includes(day) ? (days.length > 1 ? days.filter((one) => one !== day) : days) : [...days, day].sort() })}>
                {welcome.weekdays[lang][index]}
              </ControlButton>
            ))}
          </div>
        </>
      ),
      picture: (
        <div className={s.week}>
          <div>
            {DAYS.map((day) => (
              <i key={day} data-on={days.includes(day) || undefined} style={{ "--size": days.includes(day) ? 0.4 + (PLAN_MINUTES.indexOf(minutes) + 1) * 0.15 : 0.3 } as CSSProperties} />
            ))}
          </div>
          <b>{week}</b>
          <span>{x("par semaine", "a week")}</span>
        </div>
      ),
    },
    look: {
      title: x("Quelle allure lui donner ?", "How should it look?"),
      line: x("Regardez l’image changer.", "Watch the picture change."),
      answers: (
        <>
          <Tiles label={welcome.theme[lang]} items={[{ id: "light", name: welcome.light[lang] }, { id: "dark", name: welcome.dark[lang] }, { id: "system", name: welcome.system[lang], hint: x("Comme votre ordinateur", "Like your computer") }]} chosen={(id) => id === theme} onPick={(id) => setThemeChoice(id as ThemeChoice)} />
          <Tiles label={welcome.menu[lang]} items={[{ id: "full", name: x("Menu complet", "Full menu"), hint: x("Toujours là, avec les noms", "Always there, with names") }, { id: "grid", name: x("Menu grille", "Grid menu"), hint: x("Un cercle, à la demande", "One circle, when you need it") }, { id: "rail", name: x("Menu rail", "Rail menu"), hint: x("Mince, toujours là", "Slim, always there") }]} chosen={(id) => id === menu} onPick={(id) => { setMenu(id as MenuKind); saveMenuKind(id as MenuKind); }} />
          <Tiles label={welcome.textSize[lang]} items={[{ id: "default", name: x("Texte normal", "Normal text") }, { id: "large", name: x("Grand", "Large") }, { id: "largest", name: x("Très grand", "Largest") }]} chosen={(id) => id === prefs.textSize} onPick={(id) => prefer({ textSize: id as LearningPreferencesValue["textSize"] })} />
        </>
      ),
      picture: (
        <div className={s.mini} data-look={theme} data-menu={menu} data-text={prefs.textSize}>
          <div>
            <i />
            <i />
            <i />
            <i />
          </div>
          <section>
            <b />
            <span />
            <span />
            <em />
            <em />
          </section>
        </div>
      ),
    },
    help: {
      title: x("Qu’est-ce qui vous aide ?", "What helps you?"),
      line: x("Des coups de pouce, à garder ou à couper.", "Helping hands, to keep or to turn off."),
      answers: (
        <>
          <Toggle layout="row" label={welcome.hints[lang]} hint={x("Une traduction sous les phrases difficiles", "A translation under hard sentences")} checked={hints} onChange={(event) => prefer({ translationHints: event.target.checked })} />
          <Toggle layout="row" label={welcome.autoplay[lang]} hint={x("Le son part dès que la page s’ouvre", "Sound starts as the page opens")} checked={audio} onChange={(event) => prefer({ audioAutoplay: event.target.checked })} />
          <Tiles label={welcome.address[lang]} items={[{ id: "feminine", name: "Je suis ravie", hint: welcome.addressFeminine[lang] }, { id: "masculine", name: "Je suis ravi", hint: welcome.addressMasculine[lang] }, { id: "unset", name: "Je suis ravi(e)", hint: welcome.addressUnset[lang] }]} chosen={(id) => id === address} onPick={(id) => chooseAddress(id as Address)} />
        </>
      ),
      picture: (
        <div className={s.phrase}>
          <div>
            <b lang="fr">Je suis {delighted} de vous rencontrer.</b>
            {hints && <span lang="en">I am delighted to meet you.</span>}
          </div>
          {audio && (
            <p>
              {[3, 6, 4, 8, 5, 7, 3, 5, 2].map((height, index) => (
                <i key={index} style={{ "--h": height, "--i": index } as CSSProperties} />
              ))}
            </p>
          )}
        </div>
      ),
    },
    ai: {
      title: x("Quelle IA avez-vous ?", "Which AI do you have?"),
      line: x("Elle écrit vos activités. FrenchPace se sert de votre compte.", "It writes your activities. FrenchPace uses your own account."),
      answers: (
        <>
        <Tiles
          label={x("Votre IA", "Your AI")}
          items={[
            { id: "codex", name: "ChatGPT", hint: x("Recommandé : votre compte, avec Codex", "Recommended: your account, through Codex") },
            { id: "google", name: "Gemini", hint: x("Votre compte Google, avec Gemini CLI", "Your Google account, through Gemini CLI") },
            { id: "key", name: x("Une clé API", "An API key"), hint: x("Claude, OpenAI, Gemini… payée à l’usage", "Claude, OpenAI, Gemini… paid as you use it") },
            { id: "none", name: x("Pas encore", "Not yet"), hint: x("La démo marche sans IA", "The demo works without AI") },
          ]}
          chosen={(id) => id === ai}
          onPick={setPicked}
        />
        {ai !== "none" && providers && (
          <div className={s.link} data-welcome-ai={connected(ai) ? "ready" : "missing"} aria-live="polite">
            {connected(ai) ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <ConnectionIcon size={iconSize.md} aria-hidden="true" />}
            <span>{connected(ai) ? x("Déjà connecté : rien à faire.", "Already connected: nothing to do.") : x("Pas encore connecté. Vous pouvez le faire plus tard.", "Not connected yet. You can do it later.")}</span>
            {!connected(ai) && (
              <ControlLink href="/settings?tab=ai" size="row" icon={<ConnectionIcon size={iconSize.md} aria-hidden="true" />} onClick={close}>
                {x("Connecter", "Connect")}
              </ControlLink>
            )}
          </div>
        )}
        </>
      ),
      picture: (
        <div className={s.stage}>
          <GuideScene slug="welcome-ai" tone="flag-1" lang={lang} />
        </div>
      ),
    },
    ready: {
      title: name.trim() ? x(`Tout est prêt, ${name.trim()}.`, `All set, ${name.trim()}.`) : x("Tout est prêt.", "All set."),
      line: x("Par où commence-t-on ?", "Where do we start?"),
      answers: (
        <ul className={s.go}>
          {[
            { name: welcome.tryDemo[lang], line: x("Une activité, tout de suite", "An activity, right now"), Icon: PlayIcon, href: "/flashcards?tab=activities" },
            { name: welcome.openPlan[lang], line: x("Avec les réponses que vous venez de donner", "From the answers you just gave"), Icon: PlannerIcon, href: "/schedule" },
            { name: welcome.startTour[lang], line: x("Une minute, dans l’application", "One minute, in the app"), Icon: TourIcon, go: () => { keepName(); onTour(); } },
          ].map(({ name: label, line, Icon, href, go }: { name: string; line: string; Icon: typeof PlayIcon; href?: string; go?: () => void }) => (
            <li key={label}>
              <SurfaceButton href={href} onClick={go ?? close}>
                <i>
                  <Icon size={iconSize.lg} aria-hidden="true" />
                </i>
                <span>
                  <b>{label}</b>
                  <small>{line}</small>
                </span>
                <NextIcon size={iconSize.md} aria-hidden="true" />
              </SurfaceButton>
            </li>
          ))}
        </ul>
      ),
      picture: (
        <div className={s.pass}>
          <Brand />
          <b>{name.trim() || x("Vous", "You")}</b>
          <dl>
            {[
              [x("Niveau", "Level"), `${level} · ${note}`],
              [x("But", "Goal"), goalName[goal]],
              [x("Rythme", "Pace"), `${week} ${x("par semaine", "a week")}`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ),
    },
  };
  const ask = asks[kind];
  return createPortal(
    <div ref={root} popover="manual" className={s.welcome} data-welcome-step={kind} lang={lang} role="dialog" aria-labelledby="welcome-title" style={{ "--tone": step % 2 ? "var(--tint-flag-b)" : "var(--tint-flag-a)" } as CSSProperties}>
      <PageWash contained />
      <div className={s.sheet}>
        <div className={s.asking}>
          <div className={s.top}>
            <ol className={s.dots} aria-label={x("Étapes", "Steps")}>
              {STEPS.map((id, index) => (
                <li key={id}>
                  <SurfaceButton aria-label={asks[id].title} aria-current={index === step ? "step" : undefined} data-done={index < step || undefined} onClick={() => setStep(index)} />
                </li>
              ))}
            </ol>
            <ControlButton variant="icon" tooltip={x("Fermer l’accueil", "Close the welcome")} onClick={close}>
              <CloseIcon size={iconSize.md} aria-hidden="true" />
            </ControlButton>
          </div>
          <div className={s.question} key={kind}>
            <h1 id="welcome-title" ref={title} tabIndex={-1}>
              {ask.title}
            </h1>
            <p>{ask.line}</p>
            {ask.answers}
            {kind === "ready" && <p className={s.note}>{x("Tout se change plus tard dans Réglages.", "Change any of this later in Settings (Réglages).")}</p>}
          </div>
          <div className={s.steer}>
            {step > 0 && (
              <ControlButton variant="icon" size="row" tooltip={x("Retour", "Back")} onClick={() => setStep(step - 1)}>
                <BackIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
            )}
            {step < STEPS.length - 1 && (
              <ControlButton variant="primary" size="row" icon={<NextIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setStep(step + 1)}>
                {x("Continuer", "Continue")}
              </ControlButton>
            )}
          </div>
        </div>
        <div className={s.picture} key={kind} aria-hidden="true">
          {ask.picture}
        </div>
      </div>
    </div>,
    document.body,
  );
}
