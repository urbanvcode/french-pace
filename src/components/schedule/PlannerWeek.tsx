// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TickBloom from "@/components/ui/TickBloom";
import { useTooltip } from "@/components/ui/Tooltip";
import { AddToTodayIcon, CorrectIcon, InfoIcon, PlayIcon, RestDayIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skillColors, skills } from "@/lib/skill-appearance";
import { goIcons } from "./PlannerDay";
import { at, heading, say, skillOf, upper, type Day, type Planner } from "./planner-parts";
import s from "./Planner.module.css";

type TriggerProps = Pick<ComponentProps<"button">, "ref" | "onClick" | "aria-label">;

/** An activity of the week, opened beside its mark: start it, tick it or read its method without leaving the week. */
function Peek({ planner, day, activity, onOpen, children }: { planner: Planner; day: Day; activity: Activity; onOpen: () => void; children: (props: TriggerProps) => ReactNode }) {
  const skill = skillOf(activity);
  const { objective, context } = studentActivityCopy(activity);
  const { launch, launchState } = planner;
  const word = planner.wordFor(activity);
  const Go = goIcons[word];
  const { trigger, handlers, node } = useTooltip(`${heading(activity)} · ${formatMinutes(activity.minutes)}${activity.checked ? " · terminée" : ""}`);
  return (
    <>
      <Popover
        label={heading(activity)}
        align="side"
        className={activity.checked ? s.peekDone : ""}
        trigger={({ ref, onClick, ...props }) =>
          children({
            ...props,
            ...handlers,
            ref: (element: HTMLButtonElement | null) => {
              trigger.current = element;
              ref.current = element;
            },
            onClick: () => {
              handlers.onClick();
              onOpen();
              onClick();
            },
            "aria-label": `${heading(activity)}, ${formatMinutes(activity.minutes)}${activity.checked ? ", terminée" : ""}`,
          })
        }
      >
        {(close) => (
          <div className={s.peek} style={{ "--tone": skillColors[skill] } as CSSProperties}>
            <span className={s.peekHead}>
              <SkillMark skill={skill} size="md" />
              <span>
                <b>
                  {skills[skill].shortLabel} · {formatMinutes(activity.minutes)}
                </b>
                <small>{day.key === planner.today ? "Aujourd’hui" : upper(say(day.key, { weekday: "long", day: "numeric", month: "long" }))}{activity.checked ? " · terminée" : ""}</small>
              </span>
            </span>
            <h3>
              <French text={heading(activity)} />
            </h3>
            {(context || objective) && (
              <p>
                <French text={context || objective} />
              </p>
            )}
            <div className={s.peekActions}>
              <ControlButton size="row" variant="primary" icon={<Go size={iconSize.md} aria-hidden="true" />} aria-label={launchState(activity).label} onClick={() => launch(activity)}>
                {word}
              </ControlButton>
              <span className={s.tick}>
                <ControlButton variant="icon" size="row" tooltip={activity.checked ? "Annuler la validation" : "Valider après votre pratique"} aria-label={`${activity.checked ? "Décocher" : "Terminer"} : ${activity.title}`} aria-pressed={!!activity.checked} disabled={planner.pending} onClick={() => planner.toggle(day.key, activity)}>
                  <CorrectIcon size={iconSize.md} aria-hidden="true" />
                </ControlButton>
                <TickBloom trigger={planner.ticked.id === activity.id ? planner.ticked.count : 0} />
              </span>
              <ControlButton
                variant="icon"
                size="row"
                tooltip="Voir les consignes et la méthode"
                aria-label={`Voir les consignes : ${activity.title}`}
                onClick={() => {
                  close();
                  planner.setMethod(activity.id);
                }}
              >
                <InfoIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
              {!activity.checked && day.key < planner.today && (
                <ControlButton
                  variant="icon"
                  size="row"
                  tooltip="Ajouter à aujourd’hui"
                  disabled={planner.pending}
                  onClick={() => {
                    close();
                    planner.addToday(day.key, activity);
                  }}
                >
                  <AddToTodayIcon size={iconSize.md} aria-hidden="true" />
                </ControlButton>
              )}
            </div>
          </div>
        )}
      </Popover>
      {node}
    </>
  );
}

const dayName = (day: Day, today: string) => `${say(day.key, { weekday: "long", day: "numeric", month: "long" })}${day.key === today ? ", aujourd’hui" : ""}`;
const spent = (day: Day) => (day.rest ? "Repos" : day.done && day.done < day.total ? `${formatMinutes(day.done)} / ${formatMinutes(day.total)}` : formatMinutes(day.total));

/** The six competences across the week: a circle is an activity, larger when it is longer. */
export function Grid({ planner }: { planner: Planner }) {
  const { week, today, bySkill } = planner;
  const [hovered, setHovered] = useState<number | null>(null);
  const open = week.findIndex((day) => day.key === planner.day?.key);
  const next = planner.byKey.get(today)?.activities.find((activity) => !activity.checked)?.id;
  return (
    <div className={s.grid} data-part="grid" data-open={open >= 0 || undefined} style={{ "--columns": week.length, "--open": open } as CSSProperties} onPointerLeave={() => setHovered(null)}>
      <span className={s.here} aria-hidden="true" data-part="selection-glide" />
      <span className={s.corner}>Vos compétences</span>
      {week.map((day, index) => (
        <SurfaceButton key={day.key} className={s.gridDay} data-part="week-day" data-state={day.rest ? "rest" : undefined} data-today={day.key === today || undefined} aria-pressed={index === open} aria-label={dayName(day, today)} onPointerEnter={() => setHovered(index)} onClick={() => planner.select(day.key)}>
          <span>{day.key === today ? "auj." : say(day.key, { weekday: "short" })}</span>
          <b>{at(day.key).getDate()}</b>
        </SurfaceButton>
      ))}
      {bySkill.map(({ id, done, all }, row) => {
        const Icon = skillIcons[id];
        return (
          <div key={id} className={s.gridRow} data-part="skill-row" data-skill={id} style={{ "--tone": skillColors[id], "--share": all ? done / all : 0, "--motion-order": row } as CSSProperties}>
            <span className={s.gridSkill}>
              <SkillMark skill={id} size="md" />
              <span>
                <b>{skills[id].shortLabel}</b>
                <small>
                  {formatMinutes(done)} sur {formatMinutes(all)}
                </small>
                <i aria-hidden="true" />
              </span>
            </span>
            {week.map((day, index) => (
              <span key={day.key} className={s.cell} data-hover={(hovered === index && index !== open) || undefined} onPointerEnter={() => setHovered(index)}>
                {day.activities
                  .filter((activity) => skillOf(activity) === id)
                  .map((activity) => (
                    <Peek key={activity.id} planner={planner} day={day} activity={activity} onOpen={() => planner.select(day.key)}>
                      {(props) => (
                        <SurfaceButton
                          {...props}
                          className={s.spot}
                          data-done={activity.checked || undefined}
                          data-next={activity.id === next || undefined}
                          style={{ "--size": Math.min(1, activity.minutes / 60) } as CSSProperties}
                        >
                          {activity.checked ? <CorrectIcon size={iconSize.sm} aria-hidden="true" /> : activity.id === next ? <PlayIcon size={iconSize.md} aria-hidden="true" /> : <Icon size={activity.minutes < 30 ? iconSize.xs : iconSize.md} aria-hidden="true" />}
                        </SurfaceButton>
                      )}
                    </Peek>
                  ))}
                {day.rest && row === 2 && <RestDayIcon size={iconSize.lg} aria-hidden="true" />}
              </span>
            ))}
          </div>
        );
      })}
      <span className={s.sumName}>Plus le cercle est grand, plus c’est long.</span>
      {week.map((day) => (
        <span key={day.key} className={s.sum}>
          {spent(day)}
        </span>
      ))}
    </div>
  );
}

/** The seven days side by side, each its steps. */
export function Week({ planner }: { planner: Planner }) {
  const { week, today } = planner;
  const open = week.findIndex((day) => day.key === planner.day?.key);
  return (
    <div className={s.week} data-part="week" data-open={open >= 0 || undefined} style={{ "--columns": week.length, "--open": open } as CSSProperties}>
      <span className={s.here} aria-hidden="true" data-part="selection-glide" />
      {week.map((day, index) => (
        <div key={day.key} className={s.day} data-today={day.key === today || undefined} style={{ "--motion-order": index } as CSSProperties}>
          <SurfaceButton className={s.dayWhole} data-part="week-day" data-state={day.rest ? "rest" : undefined} aria-pressed={index === open} aria-label={`${dayName(day, today)} : ${day.rest ? "repos" : formatMinutes(day.total)}`} onClick={() => planner.select(day.key)}>
            <span className={s.dayHead}>
              <span>{day.key === today ? "auj." : say(day.key, { weekday: "short" })}</span>
              <b>{at(day.key).getDate()}</b>
            </span>
          </SurfaceButton>
          {day.rest || !day.activities.length ? (
            <span className={s.restDay}>
              <RestDayIcon size={iconSize.lg} aria-hidden="true" />
              Repos
            </span>
          ) : (
            <ul className={s.pieces}>
              {day.activities.map((activity) => {
                const skill = skillOf(activity);
                const Icon = activity.checked ? CorrectIcon : skillIcons[skill];
                return (
                  <li key={activity.id} style={{ "--tone": skillColors[skill] } as CSSProperties}>
                    <Peek planner={planner} day={day} activity={activity} onOpen={() => planner.select(day.key)}>
                      {(props) => (
                        <SurfaceButton {...props} className={s.piece} data-done={activity.checked || undefined}>
                          <span className={s.pieceDot}>
                            <Icon size={iconSize.sm} aria-hidden="true" />
                          </span>
                          <span className={s.pieceName}>{skills[skill].shortLabel}</span>
                        </SurfaceButton>
                      )}
                    </Peek>
                  </li>
                );
              })}
            </ul>
          )}
          <small>{day.rest ? "" : spent(day)}</small>
        </div>
      ))}
    </div>
  );
}
