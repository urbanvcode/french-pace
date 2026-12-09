// One-off: give each upcoming, never-opened day of the active plan its own mission.
//
//   npx tsx scripts/refresh-day-missions.mts preview   on a fresh copy of prisma/dev.db in fp-work;
//                                                      writes the before/after list next to the copy
//   npx tsx scripts/refresh-day-missions.mts apply --yes
//                                                      on the learner's database, after a backup in
//                                                      data/backups. Only after the learner said yes.
//
// Uses the app's saved AI provider (a few calls, one per two weeks of plan). No audio is made.
import fs from "node:fs";
import path from "node:path";

const [mode, ...flags] = process.argv.slice(2);
if (!["preview", "apply"].includes(mode)) throw new Error("Use preview or apply --yes.");
const learner = path.resolve("prisma/dev.db");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
let database = learner;
if (mode === "preview") {
  const folder = path.join("E:/Generation/fp-work/mission-refresh", stamp);
  fs.mkdirSync(folder, { recursive: true });
  database = path.join(folder, "copy.sqlite");
  // A consistent copy even while the app has the database open (WAL).
  const { DatabaseSync } = await import("node:sqlite");
  const source = new DatabaseSync(learner, { readOnly: true });
  source.exec(`VACUUM INTO '${database.replaceAll("\\", "/")}'`);
  source.close();
} else {
  if (!flags.includes("--yes")) throw new Error("apply changes the learner's plan: add --yes once they agreed.");
  const backup = path.resolve("data/backups", `dev-before-mission-refresh-${stamp}.db`);
  const { DatabaseSync } = await import("node:sqlite");
  const source = new DatabaseSync(learner, { readOnly: true });
  source.exec(`VACUUM INTO '${backup.replaceAll("\\", "/")}'`);
  source.close();
  console.log(`Backup: ${backup}`);
}
// The schema names prisma/dev.db; the app's own client is replaced by one on the chosen file.
const { PrismaClient } = await import("@prisma/client-frenchprep-v4");
(globalThis as { prismaV4?: unknown }).prismaV4 = new PrismaClient({
  datasources: { db: { url: `file:${database.replaceAll("\\", "/")}?socket_timeout=15` } },
});

const { db } = await import("../src/lib/db");
const { refreshDayMissions } = await import("../src/lib/server/refresh-day-missions");
const { savedAIProvider } = await import("../src/lib/server/ai-provider-setting");
const { localDate } = await import("../src/lib/schedule/planner");

const provider = await savedAIProvider();
if (!provider) throw new Error("No AI provider is saved in the app.");
const schedule = await db.studySchedule.findFirst({ where: { active: true }, orderBy: { createdAt: "desc" } });
if (!schedule) throw new Error("No active plan.");
console.log(`Plan: ${schedule.title} · provider ${provider} · database ${database}`);
const result = await refreshDayMissions({ scheduleId: schedule.id, provider, today: localDate(), apply: true, onProgress: (done, total) => console.log(`${done}/${total} days`) });
const lines = result.changes.map(
  (c) => `${c.date}\n  avant : ${c.before.topic}\n  après : ${c.after.topic} (${c.after.setting ?? "?"})\n  titres : ${c.after.titles.join(" | ")}`,
);
const report = mode === "preview" ? path.join(path.dirname(database), "changes.txt") : path.resolve("data/backups", `mission-refresh-${stamp}.txt`);
fs.writeFileSync(report, lines.join("\n\n"));
console.log(`${result.changes.length} days changed. List: ${report}`);
await db.$disconnect();
