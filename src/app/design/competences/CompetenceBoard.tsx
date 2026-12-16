// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import SkillMark from "@/components/ui/SkillMark";
import { skillIcons } from "@/components/ui/skill-icons";
import { skills, type SkillId } from "@/lib/skill-appearance";
import { contrast, mix, separation } from "./measure";
import s from "./competences.module.css";

const order: SkillId[] = [
  "listening",
  "speaking",
  "reading",
  "writing",
  "grammar",
  "vocabulary",
];
const sampleSkill: SkillId = "reading";
const ratio = (value: number) => value.toFixed(1).replace(".", ",");

function measure(dark: boolean) {
  const card = getComputedStyle(document.documentElement)
    .getPropertyValue("--surface-card")
    .trim();
  const tones = order.map((id) =>
    dark ? skills[id].colourDark : skills[id].colour,
  );
  return {
    minText: Math.min(...tones.map((tone) => contrast(tone, card))),
    minTint: Math.min(
      ...tones.map((tone) => contrast(tone, mix(tone, 0.1, card))),
    ),
    ...separation(tones),
  };
}

/** Set A · Atelier, read from the real source, so this page shows what the app now uses. */
export default function CompetenceBoard() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const read = () =>
      setDark(document.documentElement.dataset.theme === "dark");
    read();
    const watcher = new MutationObserver(read);
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => watcher.disconnect();
  }, []);
  const measured = dark === null ? null : measure(dark);
  return (
    <div className={s.page}>
      <header className={s.intro}>
        <h1>Compétences</h1>
        <p className={s.lede}>
          L’ensemble retenu : A · Atelier. Une seule couleur, une icône et un
          libellé par compétence.
        </p>
      </header>
      <article
        className={s.column}
        data-option-set="atelier"
        data-measured={measured ? JSON.stringify(measured) : undefined}
      >
        <section aria-label="Navigation" className={s.block}>
          <span className={s.blockTitle}>Navigation</span>
          <ul className={s.nav}>
            {order.map((id) => {
              const Icon = skillIcons[id];
              return (
                <li key={id}>
                  <span
                    className={s.navIcon}
                    style={{ color: `var(--skill-${id})` }}
                  >
                    <Icon size={17} strokeWidth={1.7} />
                  </span>
                  {skills[id].label}
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label="Cartes" className={s.block}>
          <span className={s.blockTitle}>Marque et carte</span>
          <div className={s.marks}>
            {order.map((id) => (
              <SkillMark key={id} skill={id} title={skills[id].label} />
            ))}
          </div>
          <div className={s.activity}>
            <SkillMark skill={sampleSkill} size="lg" />
            <span className={s.activityText}>
              <span className={s.activityTitle}>
                La bibliothèque sans horaires
              </span>
              <span
                className={s.activitySkill}
                style={{ color: `var(--skill-${sampleSkill})` }}
              >
                {skills[sampleSkill].label}
              </span>
            </span>
          </div>
        </section>

        <section aria-label="Libellés courts" className={s.block}>
          <span className={s.blockTitle}>Libellés courts</span>
          <div className={s.chips}>
            {order.map((id) => {
              const Icon = skillIcons[id];
              return (
                <span
                  key={id}
                  className={s.chip}
                  style={
                    { "--chip-colour": `var(--skill-${id})` } as CSSProperties
                  }
                >
                  <Icon size={14} strokeWidth={1.8} />
                  {skills[id].shortLabel}
                </span>
              );
            })}
          </div>
          <ul className={s.bars}>
            {order.slice(0, 4).map((id, index) => (
              <li key={id}>
                <span className={s.barLabel}>{skills[id].shortLabel}</span>
                <span className={s.barTrack}>
                  <span
                    className={s.barFill}
                    style={{
                      width: `${[72, 48, 88, 35][index]}%`,
                      background: `var(--skill-${id})`,
                    }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Contraste mesuré" className={s.block}>
          <span className={s.blockTitle}>Mesuré dans ce thème</span>
          <dl className={s.numbers}>
            <div>
              <dt>Texte sur carte, le plus faible</dt>
              <dd>{measured ? ratio(measured.minText) : "…"}</dd>
            </div>
            <div>
              <dt>Texte sur sa teinte, le plus faible</dt>
              <dd>{measured ? ratio(measured.minTint) : "…"}</dd>
            </div>
            <div>
              <dt>Écart entre deux couleurs voisines</dt>
              <dd>{measured ? ratio(measured.normal) : "…"}</dd>
            </div>
            <div>
              <dt>Même écart, daltonisme rouge-vert</dt>
              <dd>{measured ? ratio(measured.colourBlind) : "…"}</dd>
            </div>
          </dl>
        </section>
      </article>
    </div>
  );
}
