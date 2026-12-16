// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

// Read-only planner check: reuse a displayed card, with every practice request mocked.
test("planner replaces Play with Resume and reopens a saved lesson after refresh", async ({
  page,
}) => {
  const response = await page.request.get("/api/schedule");
  const { schedules = [] } = await response.json();
  const active = schedules.find(
    (schedule: { active: boolean }) => schedule.active,
  );
  test.skip(!active, "A displayed planner is needed for this read-only check.");
  const schedule = await (
    await page.request.get(`/api/schedule/${active.id}`)
  ).json();
  const today = new Date().toLocaleDateString("en-CA");
  const day =
    schedule.days.find((item: { dateKey: string }) => item.dateKey === today) ||
    schedule.days.find(
      (item: { dateKey: string; completed: boolean }) =>
        item.dateKey >= today && !item.completed,
    ) ||
    schedule.days.at(-1);
  const activities = JSON.parse(day?.activitiesJson || "[]");
  const activity = activities.find(
    (item: { checked?: boolean; id?: string }) => !item.checked && item.id,
  );
  test.skip(
    !activity || day.completed,
    "An unfinished displayed activity is needed.",
  );
  let generationRequests = 0;
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() !== "GET") generationRequests++;
    return route.fulfill({ json: { tasks: [] } });
  });
  await page.addInitScript(
    ({ scheduleId, activityId }) => {
      localStorage.setItem(
        `frenchprep:planner-progress:${scheduleId}`,
        JSON.stringify({
          [activityId]: {
            startedAt: "2026-10-14T08:00:00Z",
            href: "/writing?prompt=resume-existing",
          },
        }),
      );
    },
    { scheduleId: active.id, activityId: activity.id },
  );
  await page.goto("/schedule");
  const resume = page
    .getByRole("button", { name: /^Reprendre l’activité : / })
    .first();
  // An icon-only round button: its name says « Reprendre », nothing is drawn.
  await expect(resume).toHaveAccessibleName(/^Reprendre l’activité : /);
  await page.reload();
  await expect(resume).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("planner-resume.png"),
    fullPage: true,
  });
  await resume.click();
  await expect(page).toHaveURL(/writing\?prompt=resume-existing/);
  expect(generationRequests).toBe(0);
});
