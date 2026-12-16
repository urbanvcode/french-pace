// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { PLAN_DEFAULT, PLAN_DRAFT_KEY, PLAN_MINUTES, type PlanDraft } from "@/lib/plan-draft";
import { useLearnerProfile } from "@/components/shelf/ProfilePanel";
import { playSound } from "@/lib/sound-effects";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import Tabs from "@/components/ui/Tabs";
import {
  AiIcon,
  CloseIcon,
  ConnectionIcon,

  ExamIcon,
  DurationIcon,
  DateIcon,
  PlayIcon,
  CorrectIcon,
  HintIcon,
  LevelIcon,
  ProfileIcon,
  SourceAudioIcon,
  TextSizeIcon,
  DarkThemeIcon,
  LicenceIcon,
  LightThemeIcon,
  MenuCompactIcon,
  MenuFullIcon,
  SettingsIcon,
  SystemThemeIcon,
  NextIcon,
  PlannerIcon,
  PreviousIcon,
  ShieldIcon,
  TourIcon,
  TranslateIcon,
  iconSize,
} from "@/components/ui/icons";
import { fill, tourSteps, welcome, type HelpLang } from "@/lib/help-content";
import {
  readOnboarding,
  saveOnboarding,
  TOUR_EVENT,
  TOUR_MENU_EVENT,
  WELCOME_EVENT,
} from "@/lib/onboarding";
import { RowMark } from "@/components/ui/SectionHeading";
import { PLACE_ICONS } from "@/components/help/space-icons";
import {
  readMenuCompact,
  saveMenuCompact,
  subscribeMenuLayout,
} from "@/lib/menu-layout";
import type { ThemeChoice } from "@/lib/theme-boot";
import { setThemeChoice, useThemeChoice } from "@/lib/theme-switch";
import QuotedText from "@/components/ui/QuotedText";
import TextField from "@/components/ui/TextField";
import SurfaceButton from "@/components/ui/SurfaceButton";
import GuideScene from "@/components/help/GuideScene";
import {
  getLearningPreferences,
  saveLearningPreferences,
  DEFAULT_LEARNING_PREFERENCES,
  type LearningPreferencesValue,
} from "@/components/settings/LearningPreferences";
import s from "./Onboarding.module.css";

const POINT_ICONS = [PlannerIcon, AiIcon, ShieldIcon, LicenceIcon];
const PROVIDER_NAMES: Record<string, string> = {
  "gemini-cli": "Gemini CLI",
  gemini: "Gemini",
  anthropic: "Claude (API)",
  openai: "OpenAI (API)",
  openrouter: "OpenRouter",
};

/** FR or EN for the welcome and the tour; the choice is kept for Aide too. */
export function LanguageSwitch({
  lang,
  onChange,
}: {
  lang: HelpLang;
  onChange: (lang: HelpLang) => void;
}) {
  return (
    <Tabs<HelpLang>
      label={lang === "fr" ? "Langue" : "Language"}
      value={lang}
      onChange={onChange}
      items={[
        {
          id: "fr",
          label: "Français",
          icon: <TranslateIcon size={iconSize.sm} />,
        },
        {
          id: "en",
          label: "English",
          icon: <TranslateIcon size={iconSize.sm} />,
        },
      ]}
    />
  );
}

type Provider = { id: string; configured: boolean };
const WELCOME_STEPS = ["intro", "settings", "study", "ai", "tour"] as const;
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
type Address = "feminine" | "masculine" | "unset";
/** The longer welcome (« Vos études », a plan, a scene on each step), shown at /design/welcome until approved. */
const NEXT_STEPS = ["intro", "settings", "study", "plan", "ai", "start"] as const;
type StepKind = (typeof NEXT_STEPS)[number] | (typeof WELCOME_STEPS)[number];
const EXAMS = [
  { id: "tcf", label: "TCF Canada" },
  { id: "tef", label: "TEF Canada" },
  { id: "delf_b1", label: "DELF B1" },
  { id: "delf_b2", label: "DELF B2" },
];
const SCENE_OF: Partial<Record<StepKind, string>> = {
  intro: "welcome-intro",
  settings: "welcome-looks",
  study: "welcome-level",
  plan: "welcome-plan",
  ai: "welcome-ai",
  start: "welcome-start",
};

function readJson<T>(key: string, fallback: T): T {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) || "{}") };
  } catch {
    return fallback;
  }
}

/** « Votre programme »: the goal and the time, kept as a draft that Planifier offers to confirm. */
function PlanStep({ lang }: { lang: HelpLang }) {
  const t = (text: Record<HelpLang, string>) => text[lang];
  const [plan, setPlan] = useState<PlanDraft>(PLAN_DEFAULT);
  useEffect(() => setPlan(readJson(PLAN_DRAFT_KEY, PLAN_DEFAULT)), []);
  const update = (patch: Partial<PlanDraft>) =>
    setPlan((current) => {
      const next = { ...current, ...patch };
      localStorage.setItem(PLAN_DRAFT_KEY, JSON.stringify(next));
      return next;
    });
  // Monday first; the plan counts days as JavaScript does (Sunday 0).
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <>
      <p className={s.lead}><QuotedText text={t(welcome.planLead)} /></p>
      <div className={s.settings}>
        <div className={s.settingRow} data-welcome-goal>
          <span className={s.settingLabel}>
            <ExamIcon size={iconSize.sm} aria-hidden="true" /> {t(welcome.goal)}
          </span>
          <Tabs<PlanDraft["track"]>
            label={t(welcome.goal)}
            value={plan.track}
            onChange={(track) => update({ track })}
            items={[
              { id: "learning", label: t(welcome.goalDaily) },
              { id: "exam", label: t(welcome.goalExam) },
            ]}
          />
        </div>
        {plan.track === "exam" ? (
          <div className={s.settingRow} data-welcome-exam>
            <span className={s.settingLabel}>{t(welcome.exam)}</span>
            <Tabs<string> label={t(welcome.exam)} value={plan.examType} onChange={(examType) => update({ examType })} items={EXAMS} />
          </div>
        ) : null}
        <div className={s.settingRow} data-welcome-minutes>
          <span className={s.settingLabel}>
            <DurationIcon size={iconSize.sm} aria-hidden="true" /> {t(welcome.minutes)}
          </span>
          <Tabs<string>
            label={t(welcome.minutes)}
            value={String(plan.minutes)}
            onChange={(next) => update({ minutes: Number(next) })}
            items={PLAN_MINUTES.map((m) => ({ id: String(m), label: m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h` }))}
          />
        </div>
        <div className={s.settingRow} data-welcome-days>
          <span className={s.settingLabel}>
            <DateIcon size={iconSize.sm} aria-hidden="true" /> {t(welcome.days)}
          </span>
          <span className={s.days} role="group" aria-label={t(welcome.days)}>
            {order.map((day, i) => {
              const on = plan.weekdays.includes(day);
              return (
                <ControlButton
                  key={day}
                  variant="icon"
                  size="row"
                  className={s.dayToggle}
                  aria-pressed={on}
                  aria-label={welcome.weekdayNames[lang][i]}
                  tooltip={welcome.weekdayNames[lang][i]}
                  onClick={() =>
                    update({
                      weekdays: on
                        ? plan.weekdays.length > 1
                          ? plan.weekdays.filter((d) => d !== day)
                          : plan.weekdays
                        : [...plan.weekdays, day].sort(),
                    })
                  }
                >
                  {welcome.weekdays[lang][i]}
                </ControlButton>
              );
            })}
          </span>
        </div>
      </div>
      <p className={s.steps}><QuotedText text={t(welcome.planLater)} /></p>
    </>
  );
}

/** The first name, optional, for the home page's greeting. */
/** The learner's name, kept in the same profile as Profil's, saved on leaving the field. */
function NameField({ lang }: { lang: HelpLang }) {
  const { saved, save } = useLearnerProfile();
  const [name, setName] = useState("");
  useEffect(() => setName(saved.name), [saved.name]);
  const keep = () => {
    if (name.trim() !== saved.name) void save({ ...saved, name: name.trim() });
  };
  return (
    <TextField
      label={welcome.nameLabel[lang]}
      hint={welcome.nameHint[lang]}
      value={name}
      maxLength={40}
      autoComplete="given-name"
      data-welcome-name
      onChange={(event) => setName(event.target.value)}
      onBlur={keep}
      onKeyDown={(event) => {
        if (event.key === "Enter") keep();
      }}
    />
  );
}
const ADDRESS_ENDPOINT = "/api/settings/learner-address";

/** « Vos études »: the base level and the study helps, each saved at once, as in Réglages. */
function StudyStep({ lang }: { lang: HelpLang }) {
  const t = (text: Record<HelpLang, string>) => text[lang];
  const [prefs, setPrefs] = useState<LearningPreferencesValue>(DEFAULT_LEARNING_PREFERENCES);
  const [address, setAddress] = useState<Address>("unset");
  useEffect(() => {
    setPrefs(getLearningPreferences());
    let active = true;
    void fetch(ADDRESS_ENDPOINT, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((saved: { address: "feminine" | "masculine" | null } | null) => {
        if (active && saved) setAddress(saved.address ?? "unset");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const update = (patch: Partial<LearningPreferencesValue>) => setPrefs(saveLearningPreferences(patch));
  const chooseAddress = (next: Address) => {
    const previous = address;
    setAddress(next);
    fetch(ADDRESS_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: next === "unset" ? null : next }),
    })
      .then((r) => {
        if (!r.ok) setAddress(previous);
      })
      .catch(() => setAddress(previous));
  };
  const levelIndex = Math.max(0, LEVELS.indexOf(prefs.defaultLevel as (typeof LEVELS)[number]));
  const onOff = (value: boolean, onChange: (next: boolean) => void, label: string) => (
    <Tabs<"on" | "off">
      label={label}
      value={value ? "on" : "off"}
      onChange={(next) => onChange(next === "on")}
      items={[
        { id: "on", label: t(welcome.on), icon: <CorrectIcon size={iconSize.sm} /> },
        { id: "off", label: t(welcome.off), icon: <CloseIcon size={iconSize.sm} /> },
      ]}
    />
  );
  return (
    <>
      <p className={s.lead}><QuotedText text={t(welcome.studyLead)} /></p>
      <div className={s.settings}>
        <div className={s.settingRow} data-welcome-level>
          <span className={s.settingLabel}>
            <LevelIcon size={iconSize.sm} aria-hidden="true" /> {t(welcome.level)}
            <span className={s.settingNote}> · {welcome.levelNotes[lang][levelIndex]}</span>
          </span>
          <Tabs<(typeof LEVELS)[number]>
            label={t(welcome.level)}
            value={LEVELS[levelIndex]}
            onChange={(next) => update({ defaultLevel: next })}
            items={LEVELS.map((level) => ({ id: level, label: level }))}
          />
        </div>
        <div className={s.settingRow} data-welcome-address>
          <span className={s.settingLabel}>
            <ProfileIcon size={iconSize.sm} aria-hidden="true" /> {t(welcome.address)}
          </span>
          <Tabs<Address>
            label={t(welcome.address)}
            value={address}
            onChange={chooseAddress}
            items={[
              { id: "feminine", label: t(welcome.addressFeminine) },
              { id: "masculine", label: t(welcome.addressMasculine) },
              { id: "unset", label: t(welcome.addressUnset) },
            ]}
          />
          <span className={s.settingHint}><QuotedText text={t(welcome.addressHint)} /></span>
        </div>
        <div className={s.settingRow} data-welcome-hints>
          <span className={s.settingLabel}>
            <HintIcon size={iconSize.sm} aria-hidden="true" /> {t(welcome.hints)}
          </span>
          {onOff(prefs.translationHints, (v) => update({ translationHints: v }), t(welcome.hints))}
        </div>
        <div className={s.settingRow} data-welcome-autoplay>
          <span className={s.settingLabel}>
            <SourceAudioIcon size={iconSize.sm} aria-hidden="true" /> {t(welcome.autoplay)}
          </span>
          {onOff(prefs.audioAutoplay, (v) => update({ audioAutoplay: v }), t(welcome.autoplay))}
        </div>
        <div className={s.settingRow} data-welcome-text-size>
          <span className={s.settingLabel}>
            <TextSizeIcon size={iconSize.sm} aria-hidden="true" /> {t(welcome.textSize)}
          </span>
          <Tabs<LearningPreferencesValue["textSize"]>
            label={t(welcome.textSize)}
            value={prefs.textSize}
            onChange={(next) => update({ textSize: next })}
            items={[
              { id: "default", label: t(welcome.textDefault) },
              { id: "large", label: t(welcome.textLarge) },
              { id: "largest", label: t(welcome.textLargest) },
            ]}
          />
        </div>
      </div>
      <p className={s.steps} data-welcome-study-later><QuotedText text={t(welcome.studyLater)} /></p>
    </>
  );
}

/** The welcome: what FrenchPace is, connecting your own AI, then the tour or not. */
export function Welcome({
  open,
  lang,
  setLang,
  onClose,
  onTour,
  next = true,
}: {
  next?: boolean;
  open: boolean;
  lang: HelpLang;
  setLang: (lang: HelpLang) => void;
  onClose: () => void;
  onTour: () => void;
}) {
  const [step, setStep] = useState(0);
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const theme = useThemeChoice();
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const read = () => setCompact(readMenuCompact());
    read();
    return subscribeMenuLayout(read);
  }, []);
  useEffect(() => {
    if (!open) return;
    setStep(0);
    fetch("/api/providers", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Provider[]>) : []))
      .then(setProviders)
      .catch(() => setProviders([]));
  }, [open]);

  const t = (text: Record<HelpLang, string>) => text[lang];
  const codex = providers?.find((p) => p.id === "codex-cli");
  const otherConnected =
    providers
      ?.filter((p) => p.configured && p.id !== "codex-cli")
      .map((p) => PROVIDER_NAMES[p.id] ?? p.id) ?? [];
  const steps: readonly StepKind[] = next ? NEXT_STEPS : WELCOME_STEPS;
  const titleOf: Record<StepKind, Record<HelpLang, string>> = {
    intro: welcome.title,
    settings: welcome.settingsTitle,
    study: welcome.studyTitle,
    plan: welcome.planTitle,
    ai: welcome.aiTitle,
    tour: welcome.tourTitle,
    start: welcome.startTitle,
  };
  const kind = steps[step];
  const lastStep = steps.length - 1;
  const scene = next ? SCENE_OF[kind] : undefined;
  // The welcome's own sounds: a chime as it opens, a soft tick on each new step.
  const opened = useRef(false);
  useEffect(() => {
    if (open && !opened.current) playSound("welcome");
    else if (open && step > 0) playSound("step");
    opened.current = open;
  }, [open, step]);

  let body: ReactNode;
  if (kind === "intro")
    body = (
      <>
        <p className={s.lead}><QuotedText text={t(welcome.lead)} /></p>
        <ul className={s.points}>
          {welcome.points.map((point, i) => {
            const Icon = POINT_ICONS[i] ?? AiIcon;
            return (
              <li key={i} className={s.point}>
                <span className={s.pointMark} aria-hidden="true">
                  <Icon size={iconSize.sm} />
                </span>
                {t(point)}
              </li>
            );
          })}
        </ul>
        {next ? <NameField lang={lang} /> : null}
      </>
    );
  else if (kind === "settings")
    body = (
      <>
        <p className={s.lead}><QuotedText text={t(welcome.settingsLead)} /></p>
        <div className={s.settings}>
          <div className={s.settingRow}>
            <span className={s.settingLabel}>{t(welcome.language)}</span>
            <LanguageSwitch lang={lang} onChange={setLang} />
          </div>
          <div className={s.settingRow} data-welcome-theme>
            <span className={s.settingLabel}>{t(welcome.theme)}</span>
            <Tabs<ThemeChoice>
              label={t(welcome.theme)}
              value={theme}
              onChange={(next) => setThemeChoice(next)}
              items={[
                {
                  id: "light",
                  label: t(welcome.light),
                  icon: <LightThemeIcon size={iconSize.sm} />,
                },
                {
                  id: "dark",
                  label: t(welcome.dark),
                  icon: <DarkThemeIcon size={iconSize.sm} />,
                },
                {
                  id: "system",
                  label: t(welcome.system),
                  icon: <SystemThemeIcon size={iconSize.sm} />,
                },
              ]}
            />
          </div>
          <div className={s.settingRow} data-welcome-menu>
            <span className={s.settingLabel}>{t(welcome.menu)}</span>
            <Tabs<"full" | "compact">
              label={t(welcome.menu)}
              value={compact ? "compact" : "full"}
              onChange={(next) => saveMenuCompact(next === "compact")}
              items={[
                {
                  id: "full",
                  label: t(welcome.menuFull),
                  icon: <MenuFullIcon size={iconSize.sm} />,
                },
                {
                  id: "compact",
                  label: t(welcome.menuCompact),
                  icon: <MenuCompactIcon size={iconSize.sm} />,
                },
              ]}
            />
          </div>
        </div>
        <p className={s.steps}><QuotedText text={t(welcome.settingsLater)} /></p>
      </>
    );
  else if (kind === "study") body = <StudyStep lang={lang} />;
  else if (kind === "plan") body = <PlanStep lang={lang} />;
  else if (kind === "start")
    body = (
      <>
        <p className={s.lead}><QuotedText text={t(welcome.startLead)} /></p>
        <div className={s.startActions}>
          <ControlLink href="/flashcards?tab=activities" variant="secondary" icon={<PlayIcon size={iconSize.md} />} onClick={onClose} data-welcome-demo>
            {t(welcome.tryDemo)}
          </ControlLink>
          <ControlLink href="/schedule" variant="secondary" icon={<PlannerIcon size={iconSize.md} />} onClick={onClose} data-welcome-plan-link>
            {t(welcome.openPlan)}
          </ControlLink>
        </div>
      </>
    );
  else if (kind === "ai")
    body = (
      <>
        <p className={s.lead}><QuotedText text={t(welcome.aiLead)} /></p>
        <ul className={s.points}>
          {welcome.aiOptions.map((option, i) => (
            <li key={i} className={s.point}>
              <span className={s.pointMark} aria-hidden="true">
                <ConnectionIcon size={iconSize.sm} />
              </span>
              {t(option)}
            </li>
          ))}
        </ul>
        <ul className={s.status} aria-live="polite">
          <li className={s.statusRow}>
            <span>ChatGPT · Codex (Luna)</span>
            <span className={codex?.configured ? s.statusOn : s.statusValue}>
              {providers === null
                ? "…"
                : codex?.configured
                  ? t(welcome.connected)
                  : t(welcome.notConnected)}
            </span>
          </li>
          {otherConnected.length ? (
            <li className={s.statusRow}>
              <span>{otherConnected.join(", ")}</span>
              <span className={s.statusOn}>{t(welcome.connected)}</span>
            </li>
          ) : null}
        </ul>
      </>
    );
  else body = <p className={s.lead}><QuotedText text={t(welcome.tourLead)} /></p>;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t(titleOf[kind])}
      icon={
        kind === "ai" ? (
          <ConnectionIcon size={iconSize.lg} />
        ) : kind === "settings" ? (
          <SettingsIcon size={iconSize.lg} />
        ) : (
          <TourIcon size={iconSize.lg} />
        )
      }
      size="regular"
      closeButton
    >
      <div className={s.welcome} data-welcome-step={kind}>
        {scene ? <GuideScene key={scene} slug={scene} tone="flag-1" lang={lang} /> : null}
        {kind === "intro" ? (
          <div className={s.top}>
            <LanguageSwitch lang={lang} onChange={setLang} />
          </div>
        ) : null}
        {body}
        {next ? (
          <div className={s.dots} role="group" aria-label={fill(t(welcome.stepOf), { n: step + 1, total: steps.length })}>
            {steps.map((one, i) => (
              <SurfaceButton
                key={one}
                className={s.dot}
                aria-current={i === step ? "step" : undefined}
                aria-label={fill(t(welcome.stepDot), { n: i + 1, title: t(titleOf[one]) })}
                title={t(titleOf[one])}
                onClick={() => setStep(i)}
              />
            ))}
          </div>
        ) : (
          <p className={s.steps}>
            {fill(t(welcome.stepOf), {
              n: step + 1,
              total: steps.length,
            })}
          </p>
        )}
        <div className={s.actions}>
          {step > 0 ? (
            <ControlButton
              variant="quiet"
              icon={<PreviousIcon size={iconSize.md} />}
              onClick={() => setStep(step - 1)}
            >
              {t(welcome.back)}
            </ControlButton>
          ) : (
            <ControlButton
              variant="quiet"
              icon={<CloseIcon size={iconSize.md} />}
              onClick={onClose}
            >
              {t(welcome.skip)}
            </ControlButton>
          )}
          <div className={s.actionsEnd}>
            {kind === "ai" ? (
              <ControlLink
                href="/settings?tab=ai"
                variant="secondary"
                icon={<ConnectionIcon size={iconSize.md} />}
                onClick={onClose}
              >
                {t(welcome.openSettings)}
              </ControlLink>
            ) : null}
            {step < lastStep ? (
              <ControlButton
                variant="primary"
                icon={<NextIcon size={iconSize.md} />}
                onClick={() => setStep(step + 1)}
              >
                {t(welcome.next)}
              </ControlButton>
            ) : (
              <>
                {next ? null : (
                  <ControlButton
                    variant="quiet"
                    icon={<CloseIcon size={iconSize.md} />}
                    onClick={onClose}
                  >
                    {t(welcome.skip)}
                  </ControlButton>
                )}
                <ControlButton
                  variant="primary"
                  icon={<TourIcon size={iconSize.md} />}
                  onClick={onTour}
                >
                  {t(welcome.startTour)}
                </ControlButton>
              </>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

type Box = { left: number; top: number; width: number; height: number };

/** Opens or folds the compact menu (the circle in the corner) for the tour. */
const setCompactMenuOpen = (open: boolean) =>
  window.dispatchEvent(new CustomEvent(TOUR_MENU_EVENT, { detail: { open } }));

/** On screen and not hidden away (an inert or folded menu counts as hidden). */
function shown(element: Element | null): element is Element {
  if (!element || element.closest("[inert]")) return false;
  const r = element.getBoundingClientRect();
  return (
    r.width > 2 &&
    r.height > 2 &&
    r.left >= 0 &&
    r.top >= 0 &&
    r.right <= window.innerWidth &&
    r.bottom <= window.innerHeight
  );
}

/** The first match that is on screen: a page can hold the same mark twice (full menu, phone drawer). */
const firstShown = (selector: string) =>
  Array.from(document.querySelectorAll(selector)).find(shown) ?? null;

/** The same place in the compact menu, when the full one isn't showing. */
function compactTwin(selector: string): string | null {
  if (selector === ".menu-logo") return "[data-menu-circle]";
  if (selector === "[data-menu-group]") return '[data-menu-drop="/listening"]';
  const row = selector.match(/^\[data-menu-row="([^"]+)"\]$/);
  return row ? `[data-menu-drop="${row[1]}"]` : null;
}

/** What a stop lights: its own target, else its twin in the compact menu, which it opens. */
function findTarget(selector?: string): Element | null {
  if (!selector) return null;
  const own = firstShown(selector);
  if (own) return own;
  const twin = compactTwin(selector);
  // Not a menu place (the footer's Réglages): the stop scrolls it into view.
  if (!twin)
    return (
      Array.from(document.querySelectorAll(selector)).find(
        (e) => !e.closest("[inert]"),
      ) ?? null
    );
  if (!firstShown("[data-menu-circle]")) return null;
  if (twin !== "[data-menu-circle]") setCompactMenuOpen(true);
  return firstShown(twin) ?? document.querySelector(twin);
}
const PAD = 6;
const GAP = 18;
const CARD_W = 360;
const CARD_H = 290;

/** The lit window around the target, in viewport pixels; null when it isn't on screen. */
function litBox(target: Element | null): Box | null {
  if (!target) return null;
  const r = target.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return {
    left: r.left - PAD,
    top: r.top - PAD,
    width: r.width + PAD * 2,
    height: r.height + PAD * 2,
  };
}

/** Beside the lit window when there is room, else below or above it; always inside the window. */
function cardPlace(box: Box): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(CARD_W, vw - 32);
  const clampTop = (top: number) =>
    Math.min(Math.max(16, top), vh - CARD_H - 16);
  const clampLeft = (left: number) =>
    Math.min(Math.max(16, left), vw - width - 16);
  if (box.left + box.width + GAP + width <= vw - 16)
    return { left: box.left + box.width + GAP, top: clampTop(box.top) };
  if (box.left - GAP - width >= 16)
    return { left: box.left - GAP - width, top: clampTop(box.top) };
  if (box.top + box.height + GAP + CARD_H <= vh)
    return { left: clampLeft(box.left), top: box.top + box.height + GAP };
  return { left: clampLeft(box.left), top: clampTop(box.top - GAP - CARD_H) };
}

/**
 * The tour: everything dims but the one thing it explains, which sits in a soft lit window, and a
 * card beside it in Aide's look. The window glides from one stop to the next.
 */
function Tour({ lang, onEnd }: { lang: HelpLang; onEnd: () => void }) {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const step = tourSteps[index];
  const last = index === tourSteps.length - 1;
  const Mark = PLACE_ICONS[step.mark] ?? TourIcon;

  // The layer joins the browser's top layer, above every panel and popover already open.
  const layer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = layer.current;
    try {
      node?.showPopover();
    } catch {
      // A browser without popovers still shows the fixed layer.
    }
    return () => {
      try {
        node?.hidePopover();
      } catch {}
    };
  }, []);
  // The compact menu folds back when the tour ends.
  useEffect(
    () => () => {
      setCompactMenuOpen(false);
    },
    [],
  );

  useLayoutEffect(() => {
    let target = findTarget(step.target);
    target?.scrollIntoView({ block: "center" });
    // The compact menu's icons slide down after it opens: follow them until they settle.
    const update = () => {
      target = findTarget(step.target) ?? target;
      setBox(shown(target) ? litBox(target) : null);
    };
    update();
    const follow = window.setInterval(update, 120);
    const settle = window.setTimeout(() => window.clearInterval(follow), 1400);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.clearInterval(follow);
      window.clearTimeout(settle);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEnd();
      if (event.key === "ArrowRight" && !last) setIndex((i) => i + 1);
      if (event.key === "ArrowLeft" && index > 0) setIndex((i) => i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, last, onEnd]);

  const place = box ? cardPlace(box) : null;
  return createPortal(
    <div ref={layer} popover="manual" className={s.tourLayer} data-tour-layer>
      {box ? (
        <div
          className={s.spotlight}
          data-tour-spotlight
          aria-hidden="true"
          style={{
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
          }}
        />
      ) : (
        <div className={s.dimAll} aria-hidden="true" />
      )}
      <section
        key={index}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        className={`${s.tourCard} ${place ? "" : s.tourCentered}`}
        style={place ? { left: place.left, top: place.top } : undefined}
      >
        <div className={s.tourHead}>
          <RowMark icon={Mark} tone={step.tone} size="lg" />
          <span
            className={s.tourCount}
            aria-label={fill(welcome.stepOf[lang], {
              n: index + 1,
              total: tourSteps.length,
            })}
          >
            {index + 1}
            <span className={s.tourTotal}> / {tourSteps.length}</span>
          </span>
          <ControlButton
            variant="icon"
            tooltip={welcome.close[lang]}
            aria-label={welcome.close[lang]}
            onClick={onEnd}
          >
            <CloseIcon size={iconSize.md} />
          </ControlButton>
        </div>
        <div className={s.tourBody}>
          <h2 id="tour-title" className={s.tourTitle}>
            {step.title[lang]}
          </h2>
          <p className={s.tourText} aria-live="polite">
            <QuotedText text={step.text[lang]} />
          </p>
        </div>
        <div className={s.tourDots} aria-hidden="true">
          {tourSteps.map((_, i) => (
            <span
              key={i}
              className={s.tourDot}
              data-on={i === index || undefined}
              data-done={i < index || undefined}
            />
          ))}
        </div>
        <div className={s.tourFoot}>
          {index > 0 ? (
            <ControlButton
              variant="quiet"
              icon={<PreviousIcon size={iconSize.md} />}
              onClick={() => setIndex(index - 1)}
            >
              {welcome.back[lang]}
            </ControlButton>
          ) : (
            <ControlButton
              variant="quiet"
              icon={<CloseIcon size={iconSize.md} />}
              onClick={onEnd}
            >
              {welcome.skip[lang]}
            </ControlButton>
          )}
          <ControlButton
            variant="primary"
            icon={<NextIcon size={iconSize.md} />}
            onClick={() => (last ? onEnd() : setIndex(index + 1))}
          >
            {last ? welcome.done[lang] : welcome.next[lang]}
          </ControlButton>
        </div>
      </section>
    </div>,
    document.body,
  );
}

/**
 * Mounted once in the layout. On the first visit it opens the welcome and adds the starter pack to
 * an empty library (the server checks it is empty); afterwards the welcome and the tour open again
 * from Aide. Nothing else here talks to a server except reading which AI is connected.
 */
export default function Onboarding() {
  const [lang, setLangState] = useState<HelpLang>("fr");
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [touring, setTouring] = useState(false);

  useEffect(() => {
    const state = readOnboarding();
    setLangState(state.lang);
    // Only on a real first visit: never over an automated browser test.
    if (!state.welcomeSeen && !navigator.webdriver) {
      setWelcomeOpen(true);
      void fetch("/api/starter-pack", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "first-run" }),
      }).catch(() => undefined);
    }
    const onWelcome = () => {
      setLangState(readOnboarding().lang);
      setWelcomeOpen(true);
    };
    const onTour = () => {
      setLangState(readOnboarding().lang);
      setTouring(true);
    };
    window.addEventListener(WELCOME_EVENT, onWelcome);
    window.addEventListener(TOUR_EVENT, onTour);
    return () => {
      window.removeEventListener(WELCOME_EVENT, onWelcome);
      window.removeEventListener(TOUR_EVENT, onTour);
    };
  }, []);

  const setLang = useCallback((next: HelpLang) => {
    setLangState(next);
    saveOnboarding({ lang: next });
  }, []);

  const closeWelcome = useCallback(() => {
    setWelcomeOpen(false);
    saveOnboarding({ welcomeSeen: true });
  }, []);

  return (
    <>
      <Welcome
        open={welcomeOpen}
        lang={lang}
        setLang={setLang}
        onClose={closeWelcome}
        onTour={() => {
          closeWelcome();
          setTouring(true);
        }}
      />
      {touring ? (
        <Tour
          lang={lang}
          onEnd={() => {
            setTouring(false);
            saveOnboarding({ tourDone: true });
          }}
        />
      ) : null}
    </>
  );
}
