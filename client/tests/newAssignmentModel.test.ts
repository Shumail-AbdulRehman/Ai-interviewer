import assert from "node:assert/strict";
import { test } from "node:test";
import {
  preparationRetryNotice, preparePollInterval, prepareSteps, validateAssignment,
} from "../src/lib/newAssignmentModel.ts";
import type { PrepareStatus } from "../src/lib/vivaTypes.ts";

const assignment = { title: "Hash tables", deadline: "2030-12-17T17:00" };

test("validates deadline presence and the exclusive future boundary", () => {
  const deadline = Date.parse(assignment.deadline);
  assert.deepEqual(validateAssignment(assignment, true, deadline - 1), {});
  assert.deepEqual(validateAssignment(assignment, true, deadline), {
    deadline: "Choose a deadline in the future.",
  });
  assert.deepEqual(validateAssignment({ ...assignment, deadline: "" }, true, deadline), {
    deadline: "Choose a deadline date and time.",
  });
});

test("validates title boundaries and PDF presence", () => {
  assert.deepEqual(validateAssignment({ ...assignment, title: " abc " }, true, 0), {});
  assert.deepEqual(validateAssignment({ ...assignment, title: "a".repeat(120) }, true, 0), {});
  assert.deepEqual(validateAssignment({ ...assignment, title: "a".repeat(121) }, false, 0), {
    title: "Enter a title between 3 and 120 characters.",
    pdf: "Choose an assignment PDF.",
  });
  assert.ok(validateAssignment({ ...assignment, title: " ab " }, true, 0).title);
});

const preparing: PrepareStatus = {
  status: "PREPARING",
  step: "MAKE_AUDIO",
  steps: [{ key: "BUILD_GUIDE", state: "done", detail: "Found 5 topics" }],
  error: null,
};

test("marks earlier steps done and keeps server details in canonical order", () => {
  const steps = prepareSteps(preparing);
  assert.deepEqual(steps.map(({ key, state }) => [key, state]), [
    ["READ_PDF", "done"], ["BUILD_GUIDE", "done"], ["MAKE_AUDIO", "active"],
    ["SCHEDULE", "todo"], ["PUBLISH", "todo"],
  ]);
  assert.equal(steps[1].detail, "Found 5 topics");
  assert.equal(steps[2].detail, "Prepare the opening questions");
});

test("keeps all five steps complete on READY and polls only while preparing", () => {
  const ready = { ...preparing, status: "READY" } as const;
  assert.ok(prepareSteps(ready).every(({ state }) => state === "done"));
  assert.equal(preparePollInterval(ready), false);
  assert.equal(preparePollInterval({ ...preparing, status: "FAILED" }), false);
  assert.equal(preparePollInterval(preparing), 2_000);
});

test("shows the safe reason during an automatic retry and keeps polling", () => {
  const status = { ...preparing, step: "BUILD_GUIDE", error: {
    code: "GUIDE_INVALID", message: "Could not prepare the guide.", reason: "The guide needs at least 3 topics.",
  } } satisfies PrepareStatus;
  assert.deepEqual(preparationRetryNotice(status), {
    title: "Having trouble with the AI service. Retrying automatically.",
    reason: status.error.reason,
  });
  assert.equal(preparePollInterval(status), 2_000);
  assert.equal(preparationRetryNotice(preparing), undefined);
  assert.equal(preparationRetryNotice({ ...status, status: "FAILED" }), undefined);
});

test("reports an interrupted worker retry without attributing it to the AI service", () => {
  const status = { ...preparing, error: { code: "PREPARE_INTERRUPTED", message: "Preparation was interrupted." } };
  assert.equal(preparationRetryNotice(status)?.title, "Preparation was interrupted. Retrying automatically.");
});
