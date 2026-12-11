// Writes one atelier with the real AI and prints it. It changes only the database of this checkout.
// npx tsx scripts/try-atelier.mts <activityId> [times]
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { generateActivityAttempt } from "../src/lib/server/scheduled-activities";
import { requireExercise } from "../src/lib/schedule/read-exercise";
import { atelierCall } from "../src/lib/server/ateliers";

const [activityId, times = "1"] = process.argv.slice(2);
const schedule = await db.studySchedule.findFirstOrThrow({ where: { active: true }, orderBy: { createdAt: "desc" } });
for (let turn = 0; turn < Number(times); turn++) {
  const started = Date.now();
  const phases: string[] = [];
  const call = atelierCall("codex-cli", "atelier-writing");
  try {
    const { attempt } = await generateActivityAttempt({
      scheduleId: schedule.id, activityId, requestId: randomUUID(), provider: "codex-cli",
      atelier: async (prompt, phase) => {
        const at = Date.now();
        const reply = await call(prompt, phase);
        phases.push(`${phase} ${Math.round((Date.now() - at) / 1000)}s`);
        if (phase === "repairing") console.log("PROBLÈMES", (/PROBLÈMES : (.*)/u.exec(prompt) || /la bonne forme : (.*)/u.exec(prompt))?.[1].slice(0, 1800));
        return reply;
      },
    });
    const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    const atelier = requireExercise(row);
    console.log(`\n${attempt.id} · ${Math.round((Date.now() - started) / 1000)} s · ${phases.join(", ")}`);
    if (atelier.format !== "atelier") throw new Error("not an atelier");
    console.log(`${atelier.game} · ${atelier.title}\n${atelier.instructions}`);
    for (const point of atelier.points) console.log(`  • ${point.label} : ${point.rule} [${point.source || ""}]`);
    for (const round of ["discover", "play", "use"] as const) {
      console.log(`— ${round} ${"lanes" in atelier[round] ? (atelier.play.lanes || []).join(" | ") : ""} ${round === "play" ? atelier.play.start || "" : ""}`);
      for (const step of atelier[round].steps) {
        console.log(`  [${step.point}] ${step.label ? `${step.label} — ` : ""}${step.text}`);
        for (const move of step.moves)
          console.log(`     ${move.kind} ${move.ask} → ${move.kind === "type" ? `${move.answer} (${move.accepted.join(", ")}) / ${move.choices.join(" | ")}` : (move.kind === "spot" ? move.parts : move.options).map((item, index) => ([move.correct].flat().includes(index) ? `*${item}*` : item)).join(" | ")}\n       ${move.why}`);
      }
    }
    console.log(atelier.discover.summary, "\n", atelier.discover.trap, "\n", atelier.use.production);
  } catch (error) {
    console.log(`ÉCHEC ${Math.round((Date.now() - started) / 1000)} s · ${phases.join(", ")} · ${(error as Error).message}`);
  }
}
await db.$disconnect();
process.exit(0);
