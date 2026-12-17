import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { buildCreateAssignmentBody } from "../src/lib/vivaTypes.ts";

test("assignment creation sends only the trimmed title and exact deadline", () => {
  const form = {
    title: "  Hash tables  ",
    deadline: "2030-12-17T16:30:00+05:00",
    studentIds: ["participant"],
  };

  assert.deepEqual(buildCreateAssignmentBody(form), {
    title: "Hash tables",
    deadline: "2030-12-17T16:30:00+05:00",
  });
});

test("Viva sends the two-field create request and returns both bulk retake outcome lists", async () => {
  const apiUrl = new URL("../src/api/viva.api.ts", import.meta.url).href;
  const fakeTransport = `data:text/javascript,${encodeURIComponent(`
    export const posts = [];
    export async function apiPost(path, body) {
      posts.push({ path, body });
      if (path.endsWith("/viva-assignments")) return { id: "assignment" };
      return {
        granted: [{ participantId: body.participantIds[0], closesAt: body.closesAt }],
        skipped: [{ participantId: body.participantIds[1], reason: "in_interview" }],
      };
    }
    export function apiGet() { throw new Error("Unexpected GET"); }
    export function apiGetFile() { throw new Error("Unexpected GET"); }
    export function apiUpload() { throw new Error("Unexpected upload"); }
  `)}`;
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL === apiUrl) {
        if (specifier === "./platform.api") return nextResolve(fakeTransport, context);
        if (specifier === "../lib/vivaTypes") return nextResolve(`${specifier}.ts`, context);
      }
      return nextResolve(specifier, context);
    },
  });

  try {
    const api = await import("../src/api/viva.api.ts");
    const { posts } = await import(fakeTransport);

    const form = {
      title: "  Hash tables  ",
      deadline: "2030-12-17T16:30:00+05:00",
      studentIds: ["eligible"],
    };
    assert.deepEqual(await api.createAssignment("course/section", form), { id: "assignment" });
    assert.deepEqual(posts.shift(), {
      path: "/classrooms/course%2Fsection/viva-assignments",
      body: { title: "Hash tables", deadline: form.deadline },
    });

    const body = {
      participantIds: ["eligible", "busy"],
      closesAt: "2030-12-18T12:00:00.000Z",
      note: "Try again before Thursday.",
    };
    const result = await api.giveRetakes("course/assignment", body);
    assert.deepEqual(posts, [{ path: "/viva-assignments/course%2Fassignment/retakes", body }]);
    assert.deepEqual(result, {
      granted: [{ participantId: "eligible", closesAt: body.closesAt }],
      skipped: [{ participantId: "busy", reason: "in_interview" }],
    });
  } finally {
    hooks.deregister();
  }
});
