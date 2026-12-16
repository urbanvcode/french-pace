// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import { SkillGraphic } from "@/components/competence/skill-graphics";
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
        <div className={s.todayArt}>
          <SkillGraphic skill={skill} />
        </div>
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
