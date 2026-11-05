"use client";

import type { CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, PlayIcon } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { skills } from "@/lib/skill-appearance";
import { landingContent, type LandingSkill } from "./content";
import s from "./landing.module.css";

const skillVar = (skill: LandingSkill) =>
  ({ "--skill": `var(--skill-${skill})` }) as CSSProperties;
const order = (index: number) =>
  ({ "--motion-order": index }) as CSSProperties;

/**
 * PLACEHOLDER for the 9.3 graphics set: a calm geometric form in the competence's colour. The
 * layout around it is what's being reviewed, not this drawing.
 */
function PlaceholderForm({ skill }: { skill: LandingSkill }) {
  const reading = skill === "reading";
  return (
    <svg
      viewBox="0 0 320 320"
      className={s.form}
      data-placeholder="9.3"
      aria-hidden="true"
    >
      <circle cx="160" cy="160" r="150" className={s.formSoft} />
      {reading ? (
        <>
          <path d="M160 96 C128 76 88 76 60 88 V232 C88 220 128 220 160 240Z" className={s.formMid} />
          <path d="M160 96 C192 76 232 76 260 88 V232 C232 220 192 220 160 240Z" className={s.formStrong} />
        </>
      ) : (
        <>
          <circle cx="160" cy="160" r="104" className={s.formMid} />
          <circle cx="160" cy="160" r="66" className={s.formStrong} />
          <circle cx="160" cy="160" r="28" className={s.formSoft} />
        </>
      )}
    </svg>
  );
}

/**
 * The landing direction the user chose on 2026-11-05: today's activity is the screen, as one large
 * moment in the competence's colour. The rest of the page stays quiet.
 */
export default function LandingToday({ skill }: { skill: LandingSkill }) {
  const content = landingContent[skill];
  const Icon = skillIcons[skill];
  return (
    <div className={s.today} style={skillVar(skill)}>
      <section className={`${s.todayHero} motion-enter`}>
        <div className={s.todayText}>
          <span className={s.todayLabel}>
            <Icon size={18} strokeWidth={1.7} />
            {skills[skill].label} · Aujourd’hui
          </span>
          <h1 className={s.todayTitle}>{content.today.title}</h1>
          <span className={s.todayExcerpt}>{content.today.excerpt}</span>
          <span className={s.todayMeta}>{content.today.meta.join(" · ")}</span>
          <div className={s.todayActions}>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={<PlayIcon size={16} />}
              className={s.todayPrimary}
            >
              {content.begin}
            </ControlButton>
            <ControlButton
              size="comfortable"
              icon={<AiIcon size={16} />}
              className={s.todaySecondary}
            >
              Un autre sujet
            </ControlButton>
          </div>
        </div>
        <PlaceholderForm skill={skill} />
      </section>

      <section className={s.todayMore}>
        {content.stories.map((story, index) => (
          <a
            key={story.title}
            href="#"
            className={`${s.todayLink} motion-enter`}
            style={order(index + 2)}
          >
            <span className={s.todayKicker}>{story.kicker}</span>
            <span className={s.todayLinkTitle}>{story.title}</span>
            <span className={s.quiet}>{story.time}</span>
          </a>
        ))}
      </section>
    </div>
  );
}
