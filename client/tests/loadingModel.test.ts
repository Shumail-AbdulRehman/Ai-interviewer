import assert from "node:assert/strict";
import test from "node:test";
import { hasSidebar, loadingPlace } from "../src/lib/loadingModel.ts";
import { vivaPaths, vivaRoutes } from "../src/lib/vivaRoutes.ts";

test("every page with a sidebar has its own outline while it loads", () => {
  for (const path of Object.values(vivaPaths).filter(hasSidebar)) {
    const { shape } = loadingPlace(path.replace(/:\w+/g, "x"));
    assert.ok(shape !== "plain" || path === vivaPaths.joinCourse, path);
  }
});

test("the outline is chosen by the whole address, so a new assignment is a form and not a set of results", () => {
  assert.deepEqual(loadingPlace(vivaRoutes.newAssignment()), { shape: "form", title: "New assignment" });
  assert.equal(loadingPlace(vivaRoutes.assignment("a1")).shape, "results");
  assert.deepEqual(loadingPlace("/teacher/courses/c1/students"), { shape: "table", title: "Students" });
  assert.deepEqual(loadingPlace("/somewhere"), { shape: "plain" });
});

test("only getting ready and the interview have no sidebar", () => {
  assert.equal(hasSidebar(vivaRoutes.getReady("a1")), false);
  assert.equal(hasSidebar(vivaRoutes.liveInterview("a1")), false);
  assert.equal(hasSidebar(vivaRoutes.student()), true);
});
