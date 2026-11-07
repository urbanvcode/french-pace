"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  ChartIcon,
  ContinueIcon,
  ConversationIcon,
  CorrectIcon,
  GoIcon,
  ListenIcon,
  MoreIcon,
  NewsIcon,
  PictureIcon,
  PlayIcon,
  RestartIcon,
  RevisionIcon,
  TodayIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import LottieMark from "@/components/ui/LottieMark";
import SkillMark from "@/components/ui/SkillMark";
import { skillIcons } from "@/components/ui/skill-icons";
import { parseDuration } from "@/lib/motion";
import { skills } from "@/lib/skill-appearance";
import { home, type PlanItem } from "./data";
import type { Plan } from "./use-plan";
import s from "./home.module.css";

const order = (index: number) => ({ "--motion-order": index }) as CSSProperties;

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.dataset.reducedMotion === "true";

/* ---------- motion helpers ---------- */

/** Fades and rises into place the first time it scrolls into view. */
export function Reveal({
  children,
  index = 0,
  className = "",
  ...props
}: {
  children: ReactNode;
  index?: number;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "children" | "className">) {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") return setSeen(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <section
      {...props}
      ref={ref}
      style={order(index)}
      className={`${seen ? "motion-enter" : s.unseen} ${className}`}
    >
      {children}
    </section>
  );
}

/** A number that counts up to its value when it appears, and again when the value changes. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  const element = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const host = element.current;
    if (!host || typeof IntersectionObserver === "undefined") return setVisible(true);
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setVisible(true));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    if (reduced()) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = from.current;
    const length = parseDuration(
      getComputedStyle(document.documentElement).getPropertyValue("--motion-slow-reveal"),
    );
    const begin = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - begin) / length);
      setShown(Math.round(start + (value - start) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, visible]);
  return (
    <span ref={element} className={s.count}>
      {shown}
    </span>
  );
}

/** A thin bar that grows from its start to the share done. */
export function Track({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className={s.track}
    >
      <span className={s.trackFill} style={{ transform: `scaleX(${total ? done / total : 0})` }} />
    </div>
  );
}

/** One short segment per activity; each fills from its start when its activity is done. */
export function Segments({ plan }: { plan: Plan }) {
  return (
    <span className={s.segments} aria-hidden="true">
      {plan.items.map((item) => (
        <i key={item.id}>
          <b style={{ transform: `scaleX(${item.checked ? 1 : 0})` }} />
        </i>
      ))}
    </span>
  );
}

/** A circle that fills to the share done. */
export function Ring({ done, total }: { done: number; total: number }) {
  const share = total ? (done / total) * 100 : 0;
  return (
    <span className={s.ring} role="img" aria-label={`${done} activités sur ${total} terminées`}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className={s.ringTrack} cx="18" cy="18" r="15.9155" />
        <circle
          className={s.ringFill}
          cx="18"
          cy="18"
          r="15.9155"
          strokeDasharray="100"
          strokeDashoffset={100 - share}
        />
      </svg>
      <span className={s.ringText}>
        <CountUp value={done} />
        <small>/{total}</small>
      </span>
    </span>
  );
}

/* ---------- parts ---------- */

export function Kicker({ children }: { children: ReactNode }) {
  return <span className={s.kicker}>{children}</span>;
}

export function Greeting({ line, children }: { line?: boolean; children?: ReactNode }) {
  return (
    <header className={s.greeting}>
      <div>
        <span className={s.date}>
          <TodayIcon size={iconSize.sm} /> {home.date}
        </span>
        <h1 className={line ? s.titleLine : s.title}>
          <span className={s.titleA}>Votre français.</span> <span>À votre rythme.</span>
        </h1>
      </div>
      {children}
    </header>
  );
}

/** The tick on an activity: charcoal when done, with the éclosion bloom each time it is ticked. */
function CheckMark({ item, plan }: { item: PlanItem; plan: Plan }) {
  return (
    <span className={s.checkWrap}>
      <ControlButton
        variant="icon"
        tooltip={item.checked ? "Rouvrir" : "Terminer"}
        aria-label={`${item.checked ? "Rouvrir" : "Terminer"} : ${item.title}`}
        aria-pressed={item.checked}
        emphasis={item.checked}
        onClick={() => plan.toggle(item.id)}
      >
        <CorrectIcon
          size={iconSize.md}
          className={item.checked && plan.bloom?.id === item.id ? "motion-mark" : ""}
        />
      </ControlButton>
      {plan.bloom?.id === item.id && (
        <span className={s.bloom}>
          <LottieMark name="correct" className={s.bloomArt} replay={plan.bloom.n} />
        </span>
      )}
    </span>
  );
}

export function PlanRows({ plan, timeline }: { plan: Plan; timeline?: boolean }) {
  return (
    <ul
      className={`${s.plan} ${timeline ? s.timeline : ""}`}
      style={{ "--fill": plan.total ? plan.done / plan.total : 0 } as CSSProperties}
    >
      {plan.items.map((item, index) => (
        <li
          key={item.id}
          style={order(index)}
          className={`${s.planRow} ${item.checked ? s.done : ""} ${plan.next?.id === item.id ? s.next : ""} ${plan.bloom?.id === item.id && item.checked ? "motion-settle" : ""}`}
        >
          <SkillMark skill={item.skill} size="md" />
          <span className={s.planCopy}>
            <b>{item.title}</b>
            <small>{item.checked ? `${skills[item.skill].label} · terminée` : item.meta}</small>
          </span>
          <span className={s.planActions}>
            <ControlButton variant="icon" tooltip="Commencer">
              <PlayIcon size={iconSize.md} />
            </ControlButton>
            <CheckMark item={item} plan={plan} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ProgressLine({ plan }: { plan: Plan }) {
  return (
    <div className={s.progressBlock}>
      <div className={s.progressText}>
        <span>
          {plan.done} / {plan.total} activités terminées
        </span>
        <strong>{plan.allDone ? "Journée terminée" : `${plan.remaining} restantes`}</strong>
      </div>
      <Track done={plan.done} total={plan.total} label="Progression du programme du jour" />
    </div>
  );
}

export function PlanLink() {
  return (
    <ControlLink href="#" size="row" icon={<TodayIcon size={iconSize.md} />}>
      Voir le planning complet
    </ControlLink>
  );
}

/** The review count, with a small fanned deck that opens a little more when it is pointed at. */
export function ReviewLine({ dark, deck }: { dark?: boolean; deck?: boolean }) {
  return (
    <div className={`${s.review} ${dark ? s.reviewDark : ""}`}>
      {deck && (
        <span className={s.deck} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
      <span className={s.reviewCount}>
        <CountUp value={home.due} />
      </span>
      <span className={s.reviewCopy}>
        <span className={s.reviewTitle}>mots à revoir</span>
        <span className={s.reviewNote}>Une petite révision pour les garder en tête.</span>
      </span>
      <ControlButton
        variant={dark ? "secondary" : "primary"}
        size="comfortable"
        icon={<RevisionIcon size={iconSize.md} />}
        className={dark ? s.onDark : ""}
      >
        Réviser mes mots
      </ControlButton>
    </div>
  );
}

export function ResumeLine() {
  return (
    <a className={s.resume} href="#">
      <RestartIcon size={iconSize.md} />
      <span>
        <b>Là où vous en étiez : {home.resume.title}</b>
        <small>{home.resume.detail}</small>
      </span>
      <ContinueIcon size={iconSize.md} />
    </a>
  );
}

export function News({ layout }: { layout: "cards" | "list" | "lead" }) {
  return (
    <div className={`${s.news} ${s[`news_${layout}`]}`}>
      {home.news.map((story, index) => (
        <a
          href="#"
          key={story.id}
          style={order(index)}
          className={`${s.story} ${index === 0 && layout === "lead" ? s.storyLead : ""}`}
        >
          <span className={s.storyImage}>
            <PictureIcon size={iconSize.xl} />
          </span>
          <span className={s.storyCopy}>
            <small>
              {story.source} · {story.category}
            </small>
            <b>{story.title}</b>
          </span>
          <GoIcon size={iconSize.md} />
        </a>
      ))}
    </div>
  );
}

export function Totals({ grid }: { grid: "six" | "three" | "mini" }) {
  return (
    <div className={`${s.totals} ${s[`totals_${grid}`]}`}>
      {home.totals.map((total, index) => {
        const Icon = total.skill
          ? skillIcons[total.skill]
          : total.id === "talks"
            ? ConversationIcon
            : RevisionIcon;
        return (
          <div key={total.id} className={s.total} style={order(index)}>
            <Icon size={iconSize.md} />
            <strong>
              <CountUp value={total.count} />
            </strong>
            <span>{total.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={s.fold}>
      <summary>
        <MoreIcon size={iconSize.md} />
        <span>{title}</span>
        <small>{home.completed} séances terminées au total</small>
      </summary>
      <div className={s.foldBody}>{children}</div>
    </details>
  );
}

export function Recent() {
  return (
    <div className={s.recent}>
      {home.recent.map((entry) => (
        <a href="#" key={entry.id} className={s.recentRow}>
          <span className={s.recentCopy}>
            <small>{entry.label}</small>
            <b>{entry.title}</b>
          </span>
          <time>{entry.date}</time>
        </a>
      ))}
    </div>
  );
}

export function RecentHead() {
  return (
    <div className={s.sectionHead}>
      <h2>Dernières séances</h2>
      <ControlLink href="#" variant="quiet" size="row" icon={<ChartIcon size={iconSize.md} />}>
        Mes progrès
      </ControlLink>
    </div>
  );
}

export function NewsHead() {
  return (
    <div className={s.sectionHead}>
      <h2>
        <NewsIcon size={iconSize.lg} /> À la une
      </h2>
      <ControlLink href="#" variant="quiet" size="row" icon={<GoIcon size={iconSize.md} />}>
        Tout voir
      </ControlLink>
    </div>
  );
}

export function Shortcuts({ tiles }: { tiles?: boolean }) {
  return (
    <div className={`${s.shortcuts} ${tiles ? s.shortcutTiles : ""}`}>
      {home.shortcuts.map((shortcut, index) => {
        const Icon = skillIcons[shortcut.skill];
        return (
          <ControlLink
            href="#"
            key={shortcut.label}
            size="comfortable"
            icon={<Icon size={iconSize.md} />}
            className={s.shortcut}
            style={order(index)}
          >
            {shortcut.label}
          </ControlLink>
        );
      })}
    </div>
  );
}

/** Plays the word: three sound bars move while it is spoken. */
export function ListenButton({ onSpeak }: { onSpeak?: (speaking: boolean) => void }) {
  const [speaking, setSpeaking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return (
    <ControlButton
      variant="icon"
      tooltip="Écouter"
      aria-label={`Écouter : ${home.word.french}`}
      className={speaking ? s.speaking : ""}
      onClick={() => {
        if (speaking) return;
        setSpeaking(true);
        onSpeak?.(true);
        timer.current = setTimeout(() => {
          setSpeaking(false);
          onSpeak?.(false);
        }, 2000);
      }}
    >
      {speaking ? (
        <span className={s.bars} aria-hidden="true">
          {[0, 1, 2, 3].map((bar) => (
            <i key={bar} className="motion-level" style={{ "--motion-phase": `${bar * 140}ms` } as CSSProperties} />
          ))}
        </span>
      ) : (
        <ListenIcon size={iconSize.lg} />
      )}
    </ControlButton>
  );
}

export function WordMore({ relations }: { relations?: boolean }) {
  return (
    <div className={s.wordMore}>
      {relations && (
        <div className={s.relations}>
          <div>
            <Kicker>SENS PROCHES</Kicker>
            <span>{home.word.synonyms.join(" · ")}</span>
          </div>
          <div>
            <Kicker>SENS OPPOSÉS</Kicker>
            <span>{home.word.antonyms.join(" · ")}</span>
          </div>
        </div>
      )}
      <span className={s.leadOthers}>
        Et si vous retrouviez aussi… {home.word.others.map((word) => word.french).join(" · ")}
      </span>
    </div>
  );
}

export function WordBadge() {
  return (
    <span className={s.leadMeta}>
      {home.word.partOfSpeech} <Badge icon={<WordIcon size={iconSize.xs} />}>{home.word.level}</Badge>{" "}
      {home.word.english}
    </span>
  );
}
