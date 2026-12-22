// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import { speakerGender } from "@/components/flashcards/DialogueText";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import IconMark from "@/components/ui/IconMark";
import {
  BySpeakerIcon, CinemaIcon, CompareIcon, ConcealIcon, ConstructionIcon, DictationIcon, DisclosureIcon, EditIcon, ExploreIcon,
  HintIcon, InferenceIcon, KeyIcon, MatchPairsIcon, RestartIcon, SearchIcon, SetAsideIcon, TranslateIcon, WordFamilyIcon, iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import type { PublicStep } from "@/lib/atelier/engine";
import s from "./CardParts.module.css";

/** What each card of an atelier is recognised by: the game's own icon, or its round's. */
const CARD_ICON: Record<string, LucideIcon> = {
  film: CinemaIcon,
  "deux-sens": CompareIcon,
  reparer: ConstructionIcon,
  pourquoi: HintIcon,
  dictee: DictationIcon,
  enquete: SearchIcon,
  temoins: BySpeakerIcon,
  "phrase-grandit": EditIcon,
  ensemble: MatchPairsIcon,
  traduire: TranslateIcon,
  "dire-mieux": EditIcon,
  famille: WordFamilyIcon,
  "sans-le-mot": ConcealIcon,
  mission: KeyIcon,
  intrus: SetAsideIcon,
  discover: ExploreIcon,
  use: InferenceIcon,
  again: RestartIcon,
};

/** The top of a question card: its icon, its name, and how to play the first time it comes up. */
export function CardName({ icon, name, how }: { icon: string; name: string; how?: string }) {
  const Icon = CARD_ICON[icon] ?? ExploreIcon;
  return (
    <span className={s.name}>
      <IconMark tint="var(--screen-tint)" size="large">
        <Icon size={iconSize.lg} />
      </IconMark>
      <span className={s.nameText}>
        <span className={s.nameTitle}>
          <French text={name} />
        </span>
        {how && (
          <span className={t.meta}>
            <French text={how} />
          </span>
        )}
      </span>
    </span>
  );
}

/** What every turn of a game keeps in sight: the mission's goal, the sentence it starts from. */
export function Brief({ icon: Icon, label, text }: { icon: LucideIcon; label: string; text: string }) {
  return (
    <div className={s.brief}>
      <IconMark tint="var(--screen-tint)" size="small">
        <Icon size={iconSize.sm} />
      </IconMark>
      <p className={s.briefText}>
        <span className={t.label}><French text={label} /></span>
        <span>
          <French text={text} />
        </span>
      </p>
    </div>
  );
}

/** Something kept folded on the card: the situation, the notebook, the start of a conversation. */
export function Fold({ icon: Icon, label, count, open, children }: { icon: LucideIcon; label: string; count?: number; open?: boolean; children: ReactNode }) {
  return (
    <details className={s.fold} open={open}>
      <summary className={s.foldHead}>
        <IconMark tint="var(--screen-tint)" size="small">
          <Icon size={iconSize.sm} />
        </IconMark>
        <span className={t.label}>{label}</span>
        {!!count && <span className={s.count}>{count}</span>}
        <DisclosureIcon size={iconSize.md} className={s.chevron} aria-hidden="true" />
      </summary>
      <div className={s.foldBody}>{children}</div>
    </details>
  );
}

/** The same person keeps the same face through a game: their place among those who have spoken. */
export function Face({ name, cast }: { name: string; cast: string[] }) {
  return (
    <span className={s.face}>
      <ListeningAvatar seed={name} gender={speakerGender(name, Math.max(0, cast.indexOf(name)))} small />
    </span>
  );
}

/** What someone says, with their face; `children` is the line when it isn't plain text. */
export function Line({ name, cast, text, quiet = false, children }: { name: string; cast: string[]; text: string; quiet?: boolean; children?: ReactNode }) {
  return (
    <div className={s.line} data-quiet={quiet || undefined}>
      <Face name={name} cast={cast} />
      <div className={s.said}>
        <span className={s.who}>
          <span className={t.label}>{name}</span>
          {!quiet && <PracticeAudioButton text={text} label="Écouter" accessibleLabel={`Écouter ${name}`} showText />}
        </span>
        <p className={s.bubble}>{children ?? <French text={text} />}</p>
      </div>
    </div>
  );
}

/** What the learner said, on their side. */
export function Reply({ text, quiet = false }: { text: string; quiet?: boolean }) {
  return (
    <div className={s.reply} data-reply data-quiet={quiet || undefined}>
      <span className={t.label}>Vous</span>
      <p className={s.bubble}>
        <French text={text} />
      </p>
    </div>
  );
}

/** The conversation so far. Only its last exchange stays open, so the question is never pushed down. */
export function Thread({ before, cast, icon }: { before: PublicStep[]; cast: string[]; icon: LucideIcon }) {
  const exchange = (step: PublicStep) => (
    <div key={step.id} className={s.exchange}>
      {step.text && <Line quiet name={step.label ?? "Votre interlocuteur"} cast={cast} text={step.text} />}
      {step.result && <Reply quiet text={step.result} />}
    </div>
  );
  if (!before.length) return null;
  const earlier = before.slice(0, -1);
  return (
    <>
      {earlier.length > 0 && (
        <Fold icon={icon} label="Le début de la conversation" count={earlier.length}>
          {earlier.map(exchange)}
        </Fold>
      )}
      {exchange(before[before.length - 1])}
    </>
  );
}
