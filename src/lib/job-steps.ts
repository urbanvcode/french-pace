// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** A job's steps as the queue shows them, from what its code has really reported. No server code
 * here: the panel reads the same shapes. */
export type JobStepState = "done" | "running" | "failed" | "todo";
export type JobStep = { label: string; state: JobStepState };

/** What a request job saves as it goes. `plan` is there only when the steps ahead are known. */
export type StepTrail = { seen: string[]; plan?: string[] };

/** The label of a request's stage, without the feature's name: « Studio · Enregistrer » → « Enregistrer ». */
export const stepName = (stage: string) => stage.split(" · ").slice(1).join(" · ") || stage;

/** The current step goes last, so a step reached again isn't shown as done. */
export function pushStep(trail: StepTrail | undefined, step: string, plan?: string[]): StepTrail {
  const seen = (trail?.seen ?? []).filter((label) => label !== step);
  return { seen: [...seen, step], ...(plan ?? trail?.plan ? { plan: plan ?? trail?.plan } : {}) };
}

/** What the current step is doing, from where the job stands. */
const currentState = (status: string): JobStepState =>
  status === "failed" ? "failed" : ["stopped", "queued", "paused"].includes(status) ? "todo" : "running";

export function stepsOfTrail(trail: StepTrail | undefined, status: string): JobStep[] {
  if (!trail?.seen.length) return [];
  const current = trail.seen[trail.seen.length - 1];
  const labels = trail.plan?.includes(current) ? trail.plan : trail.seen;
  if (status === "completed") return labels.map((label) => ({ label, state: "done" }));
  const at = labels.indexOf(current);
  return labels.map((label, index) => ({
    label,
    state: index < at ? "done" : index === at ? currentState(status) : "todo",
  }));
}

// ---- Engine jobs ------------------------------------------------------------------------

/** An engine job's parts have the recipe's own keys, so these three are what a learner reads. */
export const ENGINE_STEPS = ["Rédaction", "Vérification", "Enregistrement"];
/** The part an activity saves itself in, and the one every recipe ends on. */
const FINAL_PARTS = new Set(["attempt", "assemble"]);
const engineStepOfKey = (key: string) =>
  FINAL_PARTS.has(key) ? ENGINE_STEPS[2] : key.startsWith("review") || /~[ra]\d/u.test(key) ? ENGINE_STEPS[1] : ENGINE_STEPS[0];

/** The step of the parts running now, the furthest along when several are. */
export function engineStepOf(runningKeys: string[]) {
  if (!runningKeys.length) return undefined;
  const reached = runningKeys.map((key) => ENGINE_STEPS.indexOf(engineStepOfKey(key)));
  return ENGINE_STEPS[Math.max(...reached)];
}

/** An engine job's steps from its part rows, for a job no request is following. Only steps it has
 * reached are listed: not every recipe has a check. */
export function stepsOfParts(parts: { key: string; status: string }[], status: string): JobStep[] {
  const labels = ENGINE_STEPS.filter((step) => parts.some((part) => engineStepOfKey(part.key) === step));
  if (!labels.length) return [];
  if (status === "completed") return labels.map((label) => ({ label, state: "done" }));
  const current = engineStepOf(parts.filter((part) => part.status === "running").map((part) => part.key));
  const failedPart = parts.some((part) => part.status === "failed");
  const at = current ? labels.indexOf(current) : labels.length - 1;
  return labels.map((label, index) => ({
    label,
    state:
      index < at
        ? "done"
        : index > at
          ? "todo"
          : current && !["failed", "stopped"].includes(status)
            ? "running"
            : status === "failed" && failedPart
              ? "failed"
              : status === "failed" || status === "stopped"
                ? currentState(status)
                : "todo",
  }));
}
