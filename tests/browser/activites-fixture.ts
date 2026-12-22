// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Page } from "@playwright/test";
import { db } from "../../src/lib/db";
import { addDays, localDate, weekday } from "../../src/lib/schedule/planner";

/**
 * Real rows for the Activités list (12.15): one active programme with past, present and future
 * activities in all six competences, on-demand activities, and attempts that make an activity
 * resumable, corrected or failed. Everything it creates carries the ids below.
 */
export const SCHEDULE = "activites-fixture";
export const TITLE = "Activités fixture";
const today = localDate();
export const ON_DEMAND = `on-demand-${today}`;

const catalogue = [
  { skill: "listening", title: "Écouter un bulletin météo", minutes: 20, learningStage: "recognition", guidance: "Repérez les températures et les régions citées.", objective: "Comprendre un bulletin court sans le texte." },
  { skill: "grammar", title: "Le passé composé avec être", minutes: 15, learningStage: "application", grammarTopicId: "passe-compose", guidance: "Accordez le participe avec le sujet.", objective: "Raconter une journée au passé.", focusItems: ["être", "accord"] },
  { skill: "reading", category: "reading", title: "Lire l’échange entre deux voisins", minutes: 20, learningStage: "application", guidance: "Lisez les deux messages puis répondez.", objective: "Relever qui demande quoi." },
  { skill: "vocabulary", title: "Les mots du logement", minutes: 10, learningStage: "discovery", guidance: "Découvrez douze mots du logement.", focusItems: ["une caution", "un bail", "louer"] },
  { skill: "writing", title: "Écrire un message à un propriétaire", minutes: 25, learningStage: "application", guidance: "Demandez une visite en 60 à 80 mots.", objective: "Formuler une demande polie." },
  { skill: "speaking", title: "Décrire son quartier", minutes: 15, learningStage: "recall", guidance: "Parlez une minute de votre quartier.", objective: "Enchaîner trois idées sans notes." },
  { skill: "grammar", title: "Les pronoms relatifs qui et que", minutes: 15, learningStage: "correction", grammarTopicId: "pronoms-relatifs", guidance: "Corrigez les phrases.", focusItems: ["qui", "que"] },
  { skill: "vocabulary", title: "Les expressions du travail", minutes: 10, learningStage: "recall", guidance: "Sans notes, retrouvez les expressions.", focusItems: ["postuler", "un entretien"] },
] as const;

function activity(index: number, n: number, checked: boolean) {
  const item = catalogue[(index * 3 + n) % catalogue.length];
  return { ...item, id: `af-${index}-${n}`, cefrLevel: (index + n) % 4 === 0 ? "B2" : "B1", checked, ...(checked ? { checkedAt: new Date(Date.now() - 3600_000).toISOString() } : {}) };
}

/**
 * How many activities the "many" programme holds: all of them, and the ones still to come. Sundays
 * are rest days, so these depend on the day the suite runs; a spec asks here instead of hard-coding.
 */
export function manyCounts() {
  const start = addDays(today, -10);
  let total = 2; // the two on-demand ones
  let upcoming = 0;
  for (let index = 0; index < 21; index++) {
    const dateKey = addDays(start, index);
    if (weekday(dateKey) > 6) continue;
    const count = dateKey === today ? 5 : 4;
    total += count;
    if (dateKey > today) upcoming += count;
  }
  return { total, upcoming };
}

export async function clearActivities() {
  await db.studySchedule.deleteMany({ where: { OR: [{ id: SCHEDULE }, { id: ON_DEMAND }] } });
}

/** `many`: three weeks around today; `few`: two activities today; `none`: no programme at all. */
export async function seedActivities(amount: "many" | "few" | "none" = "many") {
  await clearActivities();
  await db.studySchedule.updateMany({ data: { active: false } });
  if (amount === "none") return;
  const start = addDays(today, amount === "many" ? -10 : 0);
  const length = amount === "many" ? 21 : 1;
  const days = Array.from({ length }, (_, index) => {
    const dateKey = addDays(start, index);
    const rest = amount === "many" && weekday(dateKey) > 6;
    const past = dateKey < today;
    const count = amount === "few" ? 2 : dateKey === today ? 5 : 4;
    const activities = rest
      ? []
      : Array.from({ length: count }, (_, n) =>
          // Past days are done, except every third one's last two; today's first is done.
          activity(index, n, past ? !(index % 3 === 0 && n > 1) : dateKey === today && n === 0 && amount === "many"),
        );
    return {
      dateKey,
      weekNumber: Math.floor(index / 7) + 1,
      dayLabel: "Séance",
      totalMinutes: activities.reduce((sum, a) => sum + a.minutes, 0),
      activitiesJson: JSON.stringify(activities),
      themeLabel: rest ? null : "Le logement",
      isRestDay: rest,
      completed: past && !rest && activities.every((a) => a.checked),
    };
  });
  await db.studySchedule.create({
    data: {
      id: SCHEDULE, title: TITLE, track: "exam", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1,
      startDate: start, endDate: addDays(start, length - 1), profileJson: "{}", summaryJson: "{}", active: true,
      days: { create: days },
    },
  });
  if (amount !== "many") return;
  const custom = [
    { id: "af-custom-1", skill: "listening", title: "Comprendre une annonce en gare", customTopic: "Les annonces en gare", minutes: 15, cefrLevel: "B1", guidance: "Écoutez l’annonce et répondez.", checked: false },
    { id: "af-custom-2", skill: "grammar", title: "Le subjonctif après il faut que", customTopic: "Le subjonctif", minutes: 10, cefrLevel: "B2", guidance: "Complétez les phrases.", checked: false },
  ];
  await db.studySchedule.create({
    data: {
      id: ON_DEMAND, title: "Pratique à la demande", track: "on_demand", active: false, currentLevel: "B1", targetLevel: "B1",
      planMode: "pace", hoursPerDay: 0, startDate: today, endDate: today, profileJson: JSON.stringify({ onDemand: true }), summaryJson: "{}",
      days: { create: [{ dateKey: today, weekNumber: 1, dayLabel: "À la demande", totalMinutes: 25, activitiesJson: JSON.stringify(custom) }] },
    },
  });
  // Today: the second is under way, the third is corrected, the fourth failed, the fifth is being prepared.
  const todays = JSON.parse(days.find((day) => day.dateKey === today)!.activitiesJson) as { id: string }[];
  const attempt = (n: number, status: string, extra: Record<string, unknown> = {}) => ({
    id: `af-attempt-${n}`, requestId: `00000000-0000-4000-8000-00000000000${n}`, scheduleId: SCHEDULE, activityId: todays[n].id,
    activityJson: JSON.stringify(todays[n]), provider: "gemini", status, ...extra,
  });
  await db.scheduledActivityAttempt.createMany({
    data: [
      attempt(1, "in_progress", { revision: 2 }),
      attempt(2, "completed", { completedAt: new Date(Date.now() - 1800_000) }),
      attempt(3, "failed", { error: "La préparation n’a pas abouti." }),
      attempt(4, "generating"),
    ],
  });
}

/** The app with a connection ready, the tutor's launcher out of the shots, and the chosen theme. */
export async function prepare(page: Page, theme: "light" | "dark") {
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
  }, theme);
}

export async function settle(page: Page) {
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(600);
}

/** « Filtrer » › « Afficher en »: the list as cards or as rows. The panel closes behind it. */
export async function showAs(page: Page, as: "Cartes" | "Liste") {
  await page.getByRole("button", { name: /^Filtrer/ }).click();
  const panel = page.getByRole("dialog", { name: "Filtrer et trier" });
  await panel.getByRole("tab", { name: as, exact: true }).click();
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "detached" });
}
