// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { ControlLink } from "@/components/ui/ControlButton";
import { ContinueIcon, iconSize } from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./wash.module.css";

const ids = Object.keys(skills) as SkillId[];

/** What a screen shows on its wash: real panels, with main and muted text. */
function Scene({ title, skill }: { title: string; skill?: SkillId }) {
  return (
    <Surface material="panel" padding="none" className={s.panel}>
      <span className={s.head}>
        {skill && <SkillMark skill={skill} size="sm" />}
        {title}
      </span>
      <p>Le fait d’obtenir le résultat que l’on cherchait.</p>
      <small>Un texte discret, comme une durée ou une source.</small>
    </Surface>
  );
}

/**
 * The page wash and the glass surface, the design standard from the home page.
 * `?skill=listening` shows one competence as a whole page, for measuring; without it, all of them
 * side by side with the flag wash. How a screen adopts this is in private/docs/overhaul/PROGRESS.md.
 */
export default async function WashSample({
  searchParams,
}: {
  searchParams: Promise<{ skill?: string }>;
}) {
  const { skill } = await searchParams;
  const one = ids.find((id) => id === skill);
  if (one)
    return (
      <div className={s.page} data-wash-sample>
        <PageWash skill={one} />
        <header className={s.pageHead}>
          <h1>{skills[one].label}</h1>
          <span>Un texte discret, directement sur le voile.</span>
        </header>
        <Scene title={skills[one].label} skill={one} />
        <ControlLink href="/design/wash" size="comfortable" icon={<ContinueIcon size={iconSize.md} />}>
          Toutes les compétences
        </ControlLink>
      </div>
    );
  return (
    <div className={s.page} data-wash-sample>
      <header className={s.pageHead}>
        <h1>Voile et verre</h1>
        <span>
          Le voile aux couleurs du drapeau pour les écrans sans compétence unique, et celui de la
          compétence pour une activité ou un onglet. Le réglage « Verre et voile de couleur » les
          change tous.
        </span>
      </header>
      <div className={s.grid}>
        <div className={s.scene} data-wash-scene="flag">
          <PageWash contained />
          <Scene title="Sans compétence unique" />
        </div>
        {ids.map((id) => (
          <div key={id} className={s.scene} data-wash-scene={id}>
            <PageWash skill={id} contained />
            <Scene title={skills[id].label} skill={id} />
          </div>
        ))}
      </div>
    </div>
  );
}
