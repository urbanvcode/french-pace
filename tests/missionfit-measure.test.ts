// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ActivityLedger,
  classifyCall,
  classifyFailure,
  currentIssueOf,
  findStalls,
  liveGuard,
  missionFitRejections,
  readReview,
  rejectionLabels,
  scaledTarget,
  tally,
  verdictFor,
} from "../scripts/missionfit-measure-lib";
import { approvedListeningReview } from "./fixtures/listening-modern";

const review = (patch: object) =>
  JSON.stringify({ ...approvedListeningReview, ...patch });

test("a review reply is a pass only when every key is true and no issue is listed", () => {
  const pass = readReview(review({}));
  assert.ok(pass.readable && pass.pass && pass.label === null);
  const mission = readReview(
    review({ missionFit: false, issues: ["note écrite demandée"] }),
  );
  assert.ok(
    mission.readable &&
      !mission.pass &&
      mission.label === "missionFit" &&
      mission.keysFalse[0] === "missionFit",
  );
  // Every key true but an issue listed: the app still rejects, with the label "issues".
  const issuesOnly = readReview(review({ issues: ["q2 ambiguë"] }));
  assert.ok(
    issuesOnly.readable && !issuesOnly.pass && issuesOnly.label === "issues",
  );
  const two = readReview(
    review({ missionFit: false, answerSupport: false, issues: ["x y z"] }),
  );
  assert.ok(two.readable && two.label === "missionFit, answerSupport");
  assert.equal(readReview("pas du json").readable, false);
  assert.equal(
    readReview(JSON.stringify({ missionFit: true })).readable,
    false,
  );
});

test("the app's rejection message and the repair prompt's current defect are found, not the earlier defects", () => {
  const repair = `RÉPARATION CIBLÉE D’ACTIVITÉ.\nMISSION : {}\nDÉFAUT À CORRIGER : Contrôle qualité de l’écoute (missionFit, answerSupport) : q1 faux ; q2 flou\nDÉFAUTS ANTÉRIEURS À NE PAS RÉINTRODUIRE : Contrôle qualité de l’écoute (levelFit) : trop long`;
  assert.deepEqual(rejectionLabels(currentIssueOf(repair)), [
    "missionFit, answerSupport",
  ]);
  assert.deepEqual(rejectionLabels(repair), [
    "missionFit, answerSupport",
    "levelFit",
  ]);
  assert.equal(currentIssueOf("sans ligne de défaut"), "");
  // A rejection combined with a soft editorial issue still counts once.
  assert.deepEqual(
    rejectionLabels(
      "editorialQuality : x ; Contrôle qualité de l’écoute (issues) : y",
    ),
    ["issues"],
  );
});

test("calls are named as the app names them: first a draft, later repairs, reviews and audits apart", () => {
  assert.equal(
    classifyCall("CONTRÔLE QUALITÉ INDÉPENDANT D’ÉCOUTE. x", 0).feature,
    "activity-review",
  );
  assert.equal(
    classifyCall("AUDIT FACTUEL. x", 3).feature,
    "listening-factual-audit",
  );
  assert.deepEqual(classifyCall("Crée une activité", 0), {
    kind: "draft",
    feature: "activity-draft",
    task: "activity-content",
  });
  assert.deepEqual(classifyCall("RÉPARATION CIBLÉE D’ACTIVITÉ", 1), {
    kind: "repair",
    feature: "activity-repair",
    task: "assessment",
  });
  // An empty reply asked again is the app's second draft-side call, so it is named a repair too.
  assert.equal(classifyCall("Crée une activité", 1).kind, "repair");
});

function ledgerOf(
  steps: Array<["draft"] | ["repair", string] | ["review", string]>,
  outcome: "finished" | "failed",
  error = "",
) {
  const ledger = new ActivityLedger("a1", "Écoute");
  for (const [kind, text] of steps) {
    if (kind === "draft") ledger.noteCall("Crée une activité");
    else if (kind === "repair")
      ledger.noteCall(
        `RÉPARATION CIBLÉE D’ACTIVITÉ\nDÉFAUT À CORRIGER : ${text}\n`,
      );
    else {
      ledger.noteCall("CONTRÔLE QUALITÉ INDÉPENDANT D’ÉCOUTE. x");
      ledger.noteReviewReply(text);
    }
  }
  ledger.finish(outcome, error);
  return ledger;
}
const mfMessage =
  "Contrôle qualité de l’écoute (missionFit) : une note écrite est demandée à un quiz";

test("every check is counted, passes included, and both sides agree on a rejection that was repaired", () => {
  const ledger = ledgerOf(
    [
      ["draft"],
      [
        "review",
        review({
          missionFit: false,
          issues: ["une note écrite est demandée à un quiz"],
        }),
      ],
      ["repair", mfMessage],
      ["review", "{ pas du json"],
      ["review", review({})],
    ],
    "finished",
  );
  const t = tally([ledger]);
  assert.equal(t.checks, 2);
  assert.equal(t.passes, 1);
  assert.equal(t.rejectedChecks, 1);
  assert.equal(t.unreadableReplies, 1);
  assert.equal(t.perKey.missionFit.rejections, 1);
  assert.equal(t.perKey.missionFit.checks, 2);
  assert.equal(t.perKey.answerSupport.rejections, 0);
  assert.equal(t.reconciled.consistent, 1);
  assert.equal(t.calls.review, 3);
  const rejections = missionFitRejections([ledger]);
  assert.equal(rejections.length, 1);
  assert.deepEqual(rejections[0].issues, [
    "une note écrite est demandée à un quiz",
  ]);
});

test("a last rejection ends in the final error (failed) or ships as a soft remark (finished); anything else is flagged", () => {
  const rejected = review({ missionFit: false, issues: ["hors mission"] });
  const failed = ledgerOf(
    [["draft"], ["review", rejected]],
    "failed",
    `Dernier problème : ${mfMessage}`,
  );
  assert.equal(failed.reconcile().terminalFailed, 1);
  assert.ok(failed.reconcile().consistent);
  const shipped = ledgerOf([["draft"], ["review", rejected]], "finished");
  assert.equal(shipped.reconcile().terminalShipped, 1);
  // A critical (answerSupport) rejection can never ship, so a finished activity ending on one is flagged.
  const critical = ledgerOf(
    [
      ["draft"],
      ["review", review({ answerSupport: false, issues: ["deux réponses"] })],
    ],
    "finished",
  );
  assert.equal(critical.reconcile().consistent, false);
  // A rejection the app never showed to a repair, and a repair citing a rejection no check made.
  const missing = ledgerOf(
    [["draft"], ["review", rejected], ["draft"], ["review", review({})]],
    "finished",
  );
  assert.equal(missing.reconcile().unmatched, 1);
  const extra = ledgerOf(
    [["draft"], ["repair", mfMessage], ["review", review({})]],
    "finished",
  );
  assert.equal(extra.reconcile().extraB, 1);
});

test("the target is under 5 of 34, scaled by the number of checks", () => {
  assert.equal(scaledTarget(34).limitExclusive, 5);
  assert.equal(verdictFor(4, 34).met, true);
  assert.equal(verdictFor(5, 34).met, false);
  assert.equal(verdictFor(6, 68).met, true);
  assert.equal(verdictFor(0, 0).met, false);
});

test("stalls follow the gateway's definition and failures are told apart", () => {
  assert.deepEqual(
    findStalls([10_000, 12_000, 11_000, 10_000, 13_000, 60_000, 12_000]),
    [60_000],
  );
  assert.deepEqual(findStalls([60_000, 61_000]), []);
  assert.equal(
    classifyFailure([{ kind: "rate_limit", message: "x" }]),
    "usage-limit",
  );
  assert.equal(
    classifyFailure([{ kind: "timeout", message: "x" }]),
    "provider",
  );
  assert.equal(classifyFailure([], mfMessage), "content");
});

test("a real run refuses without the live flag, on another provider, or on any model but Luna; a dry run always may start", () => {
  const luna = {
    "activity-content": "gpt-6-luna",
    assessment: "gpt-6-luna",
    "schedule-content": "gpt-6-luna",
  };
  const base = {
    dry: false,
    liveEval: "1",
    provider: "codex-cli",
    models: luna,
  };
  assert.equal(liveGuard(base), null);
  assert.match(
    liveGuard({ ...base, liveEval: undefined })!,
    /FRENCHPREP_LIVE_EVAL=1/,
  );
  assert.match(liveGuard({ ...base, provider: "gemini" })!, /not codex-cli/);
  assert.match(
    liveGuard({ ...base, models: { ...luna, assessment: "gpt-5" } })!,
    /not gpt-6-luna/,
  );
  assert.match(liveGuard({ ...base, models: {} })!, /not gpt-6-luna/);
  assert.equal(
    liveGuard({
      ...base,
      dry: true,
      liveEval: undefined,
      models: { x: "gpt-5" },
    }),
    null,
  );
});
