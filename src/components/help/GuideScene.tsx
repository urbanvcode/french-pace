// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import ControlButton from "@/components/ui/ControlButton";
import {
  AskExplainIcon,
  CorrectIcon,
  ListenIcon,
  PointerIcon,
  RestartIcon,
  SaveWordIcon,
  TranslateIcon,
  iconSize,
} from "@/components/ui/icons";
import type { HelpLang } from "@/lib/help-content";
import type { GuideTone, Text } from "@/lib/help-guides";
import s from "./GuideScene.module.css";
import type { SceneDef } from "./scenes/kit";
import { wordScenes } from "./scenes/words";
import { spaceScenes } from "./scenes/spaces";
import { skillScenes } from "./scenes/skills";
import { toolScenes } from "./scenes/tools";
import { welcomeScenes } from "./scenes/welcome";

/**
 * Aide's scenes: a small drawing at the top of a guide that shows the idea, made for Aide from the
 * app's own glass, colours and icons rather than a screenshot. It plays once when it comes into
 * view (Replay plays it again); under reduced motion the timing tokens are zero, so it shows the
 * finished picture at once.
 */

type SceneProps = { lang: HelpLang };

/** One beat in ms, read from the stage (zero under reduced motion). */
function beatMs(stage: HTMLElement) {
  const raw = getComputedStyle(stage).getPropertyValue("--motion-slow").trim();
  const value = parseFloat(raw);
  if (!Number.isFinite(value)) return 0;
  return raw.endsWith("ms") ? value : value * 1000;
}

/** A scene can be shown smaller than it is drawn: what is measured on screen, back in its own pixels. */
const scaleOf = (stage: HTMLElement, box: DOMRect) => box.width / stage.offsetWidth || 1;

/** The pointer's trip for scenes that list waypoints: it glides to each spot and rests there. */
function walk(stage: HTMLElement, def: SceneDef) {
  const pointer = stage.querySelector<HTMLElement>("[data-scene-pointer]");
  if (!pointer || !def.pointer?.length) return;
  const box = stage.getBoundingClientRect();
  const scale = scaleOf(stage, box);
  const spot = (name: string) => {
    const el = stage.querySelector<HTMLElement>(`[data-spot="${name}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return `translate(${(r.left - box.left + r.width / 2) / scale}px, ${(r.top - box.top + r.height * 0.7) / scale}px)`;
  };
  const total = def.beats ?? Math.max(...def.pointer.map((p) => p.at)) + 2;
  const from = `translate(${box.width / scale + 24}px, ${box.height / scale + 24}px)`;
  const frames: Keyframe[] = [{ offset: 0, opacity: 0, transform: from }];
  def.pointer.forEach((point, i) => {
    const place = spot(point.spot);
    if (!place) return;
    const arrive = Math.min(point.at / total, 1);
    const next = def.pointer![i + 1];
    const leave = next ? Math.max(arrive, Math.min((next.at - 1.5) / total, 1)) : 1;
    if (i === 0) frames.push({ offset: Math.max(0, arrive - 0.12), opacity: 1, transform: from });
    frames.push({ offset: arrive, opacity: 1, transform: place });
    if (leave > arrive) frames.push({ offset: leave, opacity: 1, transform: place });
  });
  if (frames[frames.length - 1].offset !== 1) frames.push({ ...frames[frames.length - 1], offset: 1 });
  pointer.getAnimations().forEach((a) => a.cancel());
  pointer.animate(frames, { duration: Math.max(1, beatMs(stage) * total), easing: "ease-in-out", fill: "both" });
}

const REPLAY: Text = { fr: "Revoir", en: "Play again" };

/** Where the pointer goes: the centre of each `[data-spot]`, relative to the stage, as CSS vars. */
function measure(stage: HTMLElement) {
  const box = stage.getBoundingClientRect();
  const scale = scaleOf(stage, box);
  stage.style.setProperty("--from-x", `${box.width / scale + 24}px`);
  stage.style.setProperty("--from-y", `${box.height / scale + 24}px`);
  stage.querySelectorAll<HTMLElement>("[data-spot]").forEach((el) => {
    const r = el.getBoundingClientRect();
    const name = el.dataset.spot;
    stage.style.setProperty(
      `--${name}-x`,
      `${(r.left - box.left + r.width / 2) / scale}px`,
    );
    stage.style.setProperty(
      `--${name}-y`,
      `${(r.top - box.top + r.height * 0.7) / scale}px`,
    );
  });
}

export default function GuideScene({
  slug,
  tone,
  lang,
  bare = false,
}: {
  slug: string;
  tone: GuideTone;
  lang: HelpLang;
  /** Inside a frame that has its own colour and edge: the drawing alone, and nothing of it cut. */
  bare?: boolean;
}) {
  const def = SCENES[slug];
  const ref = useRef<HTMLElement>(null);

  const play = useCallback(() => {
    const stage = ref.current;
    if (!stage) return;
    stage.removeAttribute("data-play");
    measure(stage);
    // A frame without the attribute, so the animations start again from the beginning.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        stage.setAttribute("data-play", "");
        if (def) walk(stage, def);
      }),
    );
  }, [def]);

  useEffect(() => {
    const stage = ref.current;
    if (!stage) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          play();
          seen.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    seen.observe(stage);
    return () => seen.disconnect();
  }, [play]);

  if (!def) return null;
  const Scene = def.draw;
  return (
    <figure
      ref={ref}
      className={`${bare ? s.bare : "material-panel"} ${s.stage}`}
      data-tone={tone}
      data-scene={slug}
      aria-hidden="true"
    >
      <Scene lang={lang} />
      <span className={s.pointer} data-scene-pointer>
        <PointerIcon size={iconSize.lg} />
      </span>
      {!bare && (
        <ControlButton
          variant="icon"
          tooltip={REPLAY[lang]}
          aria-label={REPLAY[lang]}
          className={s.replay}
          onClick={play}
        >
          <RestartIcon size={iconSize.sm} />
        </ControlButton>
      )}
    </figure>
  );
}

export function hasScene(slug: string) {
  return slug in SCENES;
}

/** A word of the sentence; `spot` lets the pointer find it. */
function Word({
  children,
  spot,
  className = "",
  style,
}: {
  children: ReactNode;
  spot?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span className={`${s.word} ${className}`} data-spot={spot} style={style}>
      {children}
    </span>
  );
}

/** Word hover: the pointer rests on a word, its preview rises; it moves on and the preview follows. */
function HoverScene({ lang }: SceneProps) {
  return (
    <div className={s.center}>
      <p className={`${s.sentence} ${s.hover}`} lang="fr">
        Je vous{" "}
        <Word spot="a" className={s.wordA}>
          préviens
          <span className={`${s.preview} ${s.previewA}`}>
            <span className={s.previewHead}>prévenir</span>
            <span className={s.previewKind}>
              {lang === "fr" ? "verbe · présent, je" : "verb · present, je"}
            </span>
            <span className={s.previewMeaning}>
              {lang === "fr" ? "avertir" : "to warn"}
            </span>
          </span>
        </Word>{" "}
        : il va{" "}
        <Word spot="b" className={s.wordB}>
          pleuvoir
          <span className={`${s.preview} ${s.previewB}`}>
            <span className={s.previewHead}>pleuvoir</span>
            <span className={s.previewKind}>
              {lang === "fr" ? "verbe · infinitif" : "verb · infinitive"}
            </span>
            <span className={s.previewMeaning}>
              {lang === "fr" ? "tomber, pour la pluie" : "to rain"}
            </span>
          </span>
        </Word>{" "}
        demain.
      </p>
    </div>
  );
}

/** Selecting several words: a drag paints the phrase, the menu opens, « Traduire » answers. */
function SelectScene({ lang }: SceneProps) {
  const phrase = ["un", "temps", "de", "chien"];
  const actions = [
    { icon: ListenIcon, label: { fr: "Écouter", en: "Listen" } },
    {
      icon: TranslateIcon,
      label: { fr: "Traduire", en: "Translate" },
      spot: "t",
    },
    { icon: AskExplainIcon, label: { fr: "Expliquer", en: "Explain" } },
    { icon: SaveWordIcon, label: { fr: "Enregistrer", en: "Save" } },
  ];
  return (
    <div className={s.center}>
      <p className={`${s.sentence} ${s.select}`} lang="fr">
        Il fait{" "}
        <span className={s.phrase}>
          {phrase.map((word, i) => (
            <Word
              key={word}
              spot={i === 0 ? "s" : i === phrase.length - 1 ? "e" : undefined}
              className={s.picked}
              style={{ "--i": i } as CSSProperties}
            >
              {word}
            </Word>
          ))}
          <span className={s.menu}>
            <span className={s.menuRow}>
              {actions.map(({ icon: Icon, label, spot }) => (
                <span
                  key={label.fr}
                  className={`${s.chip} ${spot ? s.chipPressed : ""}`}
                  data-spot={spot}
                >
                  <Icon size={iconSize.sm} />
                  {label[lang]}
                </span>
              ))}
            </span>
            <span className={s.result}>
              <TranslateIcon size={iconSize.sm} />
              <span lang="en">
                {lang === "fr" ? "un très mauvais temps" : "awful weather"}
              </span>
            </span>
          </span>
        </span>{" "}
        aujourd’hui.
      </p>
    </div>
  );
}

type Pill = { skill: string; label: Text };
const P = (skill: string, fr: string, en: string): Pill => ({
  skill,
  label: { fr, en },
});

/** Planifier: activities settle into the week, Monday's get ticked, the path fills a little. */
function PlanScene({ lang }: SceneProps) {
  const days: { name: Text; pills: Pill[] }[] = [
    {
      name: { fr: "Lun", en: "Mon" },
      pills: [
        P("listening", "Écoute", "Listening"),
        P("vocabulary", "Mots", "Words"),
      ],
    },
    {
      name: { fr: "Mar", en: "Tue" },
      pills: [P("grammar", "Grammaire", "Grammar")],
    },
    {
      name: { fr: "Mer", en: "Wed" },
      pills: [
        P("reading", "Lecture", "Reading"),
        P("speaking", "Oral", "Speaking"),
      ],
    },
    {
      name: { fr: "Jeu", en: "Thu" },
      pills: [P("writing", "Écriture", "Writing")],
    },
    {
      name: { fr: "Ven", en: "Fri" },
      pills: [
        P("vocabulary", "Mots", "Words"),
        P("listening", "Écoute", "Listening"),
      ],
    },
    { name: { fr: "Sam", en: "Sat" }, pills: [] },
    {
      name: { fr: "Dim", en: "Sun" },
      pills: [P("grammar", "Erreurs", "Mistakes")],
    },
  ];
  let order = 0;
  return (
    <div className={s.plan}>
      <div className={s.week}>
        {days.map((day, d) => (
          <div
            key={day.name.en}
            className={s.day}
            style={{ "--d": d } as CSSProperties}
          >
            <span className={s.dayName}>{day.name[lang]}</span>
            {day.pills.length ? (
              day.pills.map((pill) => (
                <span
                  key={pill.label.en}
                  className={s.pill}
                  data-skill={pill.skill}
                  style={{ "--i": order++ } as CSSProperties}
                >
                  {d === 0 ? (
                    <span className={s.tick}>
                      <CorrectIcon size={iconSize.sm} />
                    </span>
                  ) : null}
                  {pill.label[lang]}
                </span>
              ))
            ) : (
              <span className={s.rest}>{lang === "fr" ? "Repos" : "Rest"}</span>
            )}
          </div>
        ))}
      </div>
      <div className={s.path}>
        <span className={s.pathLabel}>B1 → B2</span>
        <span className={s.track}>
          <span className={s.fill} />
        </span>
        <span className={s.pathLabel}>
          {lang === "fr" ? "12 h sur 40 h" : "12 h of 40 h"}
        </span>
      </div>
    </div>
  );
}

const SCENES: Record<string, SceneDef> = {
  "survol-des-mots": { draw: HoverScene },
  selection: { draw: SelectScene },
  planifier: { draw: PlanScene },
  ...wordScenes,
  ...spaceScenes,
  ...skillScenes,
  ...toolScenes,
  ...welcomeScenes,
};
