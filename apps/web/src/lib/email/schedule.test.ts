import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chooseEmail, isIgnoringEmail, planUserEmails, type GoalActivity, type SentEmail } from "./schedule.ts";

const SUNDAY = new Date("2026-12-06T18:00:00Z");
const MONDAY = new Date("2026-12-07T18:00:00Z");
const daysBefore = (d: Date, days: number) => new Date(d.getTime() - days * 24 * 60 * 60 * 1000);

function goal(overrides: Partial<GoalActivity> = {}): GoalActivity {
  return {
    goalId: "g1",
    createdAt: daysBefore(SUNDAY, 30),
    pausedAt: null,
    lastOpenedAt: null,
    lastSavedAt: daysBefore(SUNDAY, 2),
    lastStepDoneAt: null,
    readySources: 3,
    ...overrides,
  };
}

function email(kind: SentEmail["kind"], sentAt: Date, clickedAt: Date | null = null, goalId = "g1"): SentEmail {
  return { kind, goalId, sentAt, clickedAt };
}

describe("chooseEmail", () => {
  it("sends the digest on the digest day to a goal active this week", () => {
    assert.equal(chooseEmail(goal(), [], SUNDAY, 0)?.kind, "digest");
  });

  it("sends only one digest a week", () => {
    assert.equal(chooseEmail(goal(), [email("digest", daysBefore(SUNDAY, 0.1))], SUNDAY, 0), null);
  });

  it("sends nothing on other days while the goal is active", () => {
    assert.equal(chooseEmail(goal({ lastSavedAt: daysBefore(MONDAY, 1) }), [], MONDAY, 0), null);
  });

  it("nudges once after 3 quiet days", () => {
    const g = goal({ lastSavedAt: daysBefore(MONDAY, 3) });
    assert.equal(chooseEmail(g, [], MONDAY, 0)?.kind, "nudge");
    assert.equal(chooseEmail(g, [email("nudge", daysBefore(MONDAY, 0.5))], MONDAY, 0), null);
  });

  it("nudges again after the user comes back and goes quiet again", () => {
    const g = goal({ lastSavedAt: daysBefore(MONDAY, 4) });
    assert.equal(chooseEmail(g, [email("nudge", daysBefore(MONDAY, 10))], MONDAY, 0)?.kind, "nudge");
  });

  it("checks in once after 14 quiet days", () => {
    const g = goal({ lastSavedAt: daysBefore(MONDAY, 15) });
    assert.equal(chooseEmail(g, [email("nudge", daysBefore(MONDAY, 12))], MONDAY, 0)?.kind, "checkin");
    assert.equal(chooseEmail(g, [email("checkin", daysBefore(MONDAY, 1))], MONDAY, 0), null);
  });

  it("skips paused goals and goals with nothing saved", () => {
    assert.equal(chooseEmail(goal({ pausedAt: daysBefore(SUNDAY, 1) }), [], SUNDAY, 0), null);
    assert.equal(chooseEmail(goal({ readySources: 0 }), [], SUNDAY, 0), null);
  });

  it("counts opening the goal as activity", () => {
    const g = goal({ lastSavedAt: daysBefore(MONDAY, 10), lastOpenedAt: daysBefore(MONDAY, 1) });
    assert.equal(chooseEmail(g, [], MONDAY, 0), null);
  });
});

describe("isIgnoringEmail", () => {
  const sent = [email("checkin", daysBefore(MONDAY, 1)), email("nudge", daysBefore(MONDAY, 12)), email("digest", daysBefore(MONDAY, 15))];

  it("stops after 3 unclicked emails with no visit since", () => {
    assert.equal(isIgnoringEmail(sent, daysBefore(MONDAY, 16)), true);
  });

  it("keeps sending when one was clicked", () => {
    const clicked = [...sent];
    clicked[1] = { ...clicked[1], clickedAt: daysBefore(MONDAY, 11) };
    assert.equal(isIgnoringEmail(clicked, daysBefore(MONDAY, 16)), false);
  });

  it("starts again once the user comes back", () => {
    assert.equal(isIgnoringEmail(sent, daysBefore(MONDAY, 0.5)), false);
  });

  it("needs 3 emails before it stops", () => {
    assert.equal(isIgnoringEmail(sent.slice(0, 2), daysBefore(MONDAY, 30)), false);
  });
});

describe("planUserEmails", () => {
  it("sends a digest for every active goal", () => {
    const plan = planUserEmails([goal(), goal({ goalId: "g2" })], [], SUNDAY, 0);
    assert.deepEqual(plan.map((p) => p.goalId).sort(), ["g1", "g2"]);
  });

  it("sends at most one nudge or check-in a day, for the most recent goal", () => {
    const goals = [
      goal({ goalId: "old", lastSavedAt: daysBefore(MONDAY, 20) }),
      goal({ goalId: "recent", lastSavedAt: daysBefore(MONDAY, 4) }),
    ];
    assert.deepEqual(planUserEmails(goals, [], MONDAY, 0), [{ goalId: "recent", kind: "nudge", idleDays: 4 }]);
  });

  it("sends no nudge on a day an email already went out", () => {
    const goals = [goal({ lastSavedAt: daysBefore(MONDAY, 4) })];
    assert.deepEqual(planUserEmails(goals, [email("digest", daysBefore(MONDAY, 0.2), null, "other")], MONDAY, 0), []);
  });
});
