// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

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
const WELCOME_STEPS = ["intro", "settings", "ai", "tour"] as const;

/** The welcome: what FrenchPace is, connecting your own AI, then the tour or not. */
function Welcome({
  open,
  lang,
  setLang,
  onClose,
  onTour,
}: {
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
  const titles = [
    welcome.title,
    welcome.settingsTitle,
    welcome.aiTitle,
    welcome.tourTitle,
  ];
  const kind = WELCOME_STEPS[step];
  const lastStep = WELCOME_STEPS.length - 1;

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
      title={t(titles[step])}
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
      <div className={s.welcome}>
        {kind === "intro" ? (
          <div className={s.top}>
            <LanguageSwitch lang={lang} onChange={setLang} />
          </div>
        ) : null}
        {body}
        <p className={s.steps}>
          {fill(t(welcome.stepOf), {
            n: step + 1,
            total: WELCOME_STEPS.length,
          })}
        </p>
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
                <ControlButton
                  variant="quiet"
                  icon={<CloseIcon size={iconSize.md} />}
                  onClick={onClose}
                >
                  {t(welcome.skip)}
                </ControlButton>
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
