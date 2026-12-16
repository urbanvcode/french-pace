// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { BookOpen, Flame, TimerReset, Trophy } from "lucide-react";
import { skills, type SkillId } from "@/lib/skill-appearance";
import SkillMark from "@/components/ui/SkillMark";
import Surface, { Card } from "@/components/ui/Surface";
import ControlButton from "@/components/ui/ControlButton";
import { ContinueIcon } from "@/components/ui/icons";
import s from "./samples.module.css";

/** A stand-in photo, with varied colour and hard edges so the glass has something to bend. */
function SamplePhoto() {
  return <img src="/samples/dusk.svg" alt="" className={s.photoImage} />;
}

const week: [string, Partial<Record<SkillId, number>>][] = [
  ["Lun", { listening: 28, reading: 20, writing: 12 }],
  ["Mar", { speaking: 30, grammar: 22 }],
  ["Mer", { listening: 18, vocabulary: 26, reading: 18 }],
  ["Jeu", { writing: 36, grammar: 14 }],
  ["Ven", { listening: 22, speaking: 24, vocabulary: 18 }],
  ["Sam", { reading: 42 }],
  ["Dim", { vocabulary: 16, grammar: 16 }],
];
const series: SkillId[] = [
  "listening",
  "speaking",
  "reading",
  "writing",
  "grammar",
  "vocabulary",
];

const today: [SkillId, string, string][] = [
  ["listening", "Le journal de 8 heures", "12 min"],
  ["reading", "La bibliothèque sans horaires", "9 min"],
  ["writing", "Lettre de réclamation", "20 min"],
  ["vocabulary", "Le travail à distance", "6 min"],
];

const article =
  "La mairie teste depuis septembre une bibliothèque sans horaires : les habitants y entrent avec leur carte, empruntent seuls et laissent un mot s’ils ne trouvent pas un livre. Six mois plus tard, la fréquentation a doublé, surtout le soir. Les bibliothécaires, eux, n’ont pas disparu : ils consacrent désormais leurs journées aux ateliers de lecture et aux visites dans les écoles.";

export default function SampleDashboard({
  selection,
  onPhoto,
}: {
  selection?: React.ReactNode;
  onPhoto?: React.ReactNode;
}) {
  return (
    <div className={s.dash} data-sample-dashboard>
      <div className={s.photo}>
        <SamplePhoto />
        <div className={s.photoCaption}>
          <span className={s.photoTitle}>Bonsoir</span>
          <span>Quatre activités vous attendent aujourd’hui.</span>
        </div>
        {onPhoto}
      </div>

      <div className={s.stats}>
        {[
          [Flame, "12", "jours de suite"],
          [TimerReset, "38 min", "aujourd’hui"],
          [Trophy, "B2", "niveau estimé"],
          [BookOpen, "264", "mots appris"],
        ].map(([Icon, value, note]) => {
          const Mark = Icon as typeof Flame;
          return (
            <Surface key={note as string} padding="compact">
              <Mark size={16} strokeWidth={1.7} className={s.formatIcon} />
              <span className={s.statValue}>{value as string}</span>
              <span className={s.quiet}>{note as string}</span>
            </Surface>
          );
        })}
      </div>

      <div className={s.dashColumns}>
        <Card title="Temps de travail" note="Minutes par jour, cette semaine">
          <div
            className={s.chart}
            role="img"
            aria-label="Temps de travail par jour et par compétence"
          >
            {week.map(([day, parts]) => (
              <div key={day} className={s.chartDay}>
                {series.map((id) =>
                  parts[id] ? (
                    <span
                      key={id}
                      className={s.chartSegment}
                      title={`${day}, ${skills[id].label} : ${parts[id]} min`}
                      style={{
                        height: `${parts[id]}%`,
                        background: `var(--skill-${id})`,
                      }}
                    />
                  ) : null,
                )}
              </div>
            ))}
          </div>
          <div className={s.chartDays}>
            {week.map(([day]) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className={s.legend}>
            {series.map((id) => (
              <span key={id}>
                <i
                  className={s.legendDot}
                  style={{ background: `var(--skill-${id})` }}
                />
                {skills[id].label}
              </span>
            ))}
          </div>
        </Card>
        <Card title="Aujourd’hui" note="Votre planning">
          <ul className={s.todayList}>
            {today.map(([id, title, time]) => (
              <li key={title}>
                <SkillMark skill={id} />
                <span className={s.todayItem}>{title}</span>
                <span className={s.quiet}>{time}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Surface as="article" padding="roomy" className={s.article}>
        <h2 className={s.sectionTitle}>La bibliothèque sans horaires</h2>
        <p className={s.articleText}>{article}</p>
        <p className={s.articleText}>{article}</p>
        {selection}
      </Surface>

      <div className={s.dark}>
        <span>
          <span className={s.darkTitle}>Examen blanc</span>
          <br />
          Samedi à 9 h, trois épreuves du TCF.
        </span>
        <ControlButton size="comfortable" icon={<ContinueIcon size={16} />}>
          Préparer
        </ControlButton>
      </div>

      <div className={s.dashColumns}>
        <Surface as="article" padding="roomy" className={s.article}>
          <h2 className={s.sectionTitle}>À relire</h2>
          <p className={s.articleText}>{article}</p>
        </Surface>
        <Surface padding="none" className={s.photo}>
          <SamplePhoto />
        </Surface>
      </div>
    </div>
  );
}
