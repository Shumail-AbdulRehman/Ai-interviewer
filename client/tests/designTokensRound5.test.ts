import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const designSystem = read("../../specs/DESIGN-SYSTEM.md");
const css = read("../src/index.css");
const components = read("../src/styles/viva.css");
const approved = [...designSystem.split("## Colour tokens")[1].split("\n## ")[0].matchAll(/^\| `([\w-]+)` \| `(#[\da-f]{6})` \|/gm)]
  .map(([, name, value]) => [name, value] as const);

test("the stylesheet holds exactly the approved colours, each with a Tailwind name", () => {
  assert.ok(approved.length > 20);
  assert.deepEqual(new Map([...css.matchAll(/^\s*--([\w-]+):\s*(#[\da-f]{3,8});/gm)].map(([, name, value]) => [name, value])), new Map(approved));
  const utilities = [...css.matchAll(/^\s*--color-([\w-]+):\s*([^;]+);/gm)];
  assert.deepEqual(utilities.map(([, name]) => name).sort(), approved.map(([name]) => name).sort());
  for (const [, name, value] of utilities) assert.equal(value, `var(--${name})`);
});

// These pages are kept but no address leads to them.
const unrouted = /^(?:pages\/(?:Home|Interview|Profile|Result|Dashboard)\.tsx|components\/(?:ui|product)\/|store\/)/;
const rawColour = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3})\b(?!;)|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\(/i;
const palette = /\b(?:bg|text|border|ring|outline|shadow|fill|stroke|accent|from|via|to)-(?:black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)\b/;

test("no raw colour or stock palette name appears outside the token block", () => {
  assert.doesNotMatch(components, rawColour);
  const root = new URL("../src/", import.meta.url);
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!file.endsWith(".tsx") || unrouted.test(file)) continue;
    const source = readFileSync(new URL(file, root), "utf8");
    assert.equal(source.match(rawColour)?.[0], undefined, file);
    assert.equal(source.match(palette)?.[0], undefined, file);
  }
});

test("every token a component style uses exists", () => {
  const known = new Set([...`${css}\n${components}`.matchAll(/(--[\w-]+)\s*:/g)].map(([, name]) => name));
  // Set by the component on the element itself.
  const inline = new Set(["--l", "--d", "--menu-top", "--menu-right", "--menu-bottom"]);
  for (const [, name] of components.matchAll(/var\((--[\w-]+)/g)) assert.ok(known.has(name) || inline.has(name), name);
});

test("both fonts ship with the app and the old ones are gone", async () => {
  const result = await build({ root: fileURLToPath(new URL("..", import.meta.url)), build: { write: false }, logLevel: "error" });
  assert.ok("output" in result);
  const files = result.output.map(({ fileName }) => fileName);
  for (const family of ["schibsted-grotesk-latin", "noto-naskh-arabic-arabic"]) {
    assert.ok(files.some(name => name.includes(family) && name.endsWith(".woff2")), family);
  }
  assert.ok(files.every(name => !/figtree|bricolage|hanken/.test(name)));
  const compiled = result.output.flatMap(file => file.type === "asset" && file.fileName.endsWith(".css") ? [file.source.toString()] : []).join("\n");
  assert.match(compiled, /--font:\s*["']?Schibsted Grotesk Variable/);
  assert.match(compiled, /:lang\(ur\)\)?\s*\{[^}]*font-family:\s*var\(--urdu\)/);
});

test("every repeating animation rests for people who ask for less motion, and a spinner turns slowly", () => {
  const { parse } = createRequire(import.meta.resolve("vite"))("postcss") as typeof import("postcss");
  const moving = new Set<string>();
  const rested = new Map<string, string>();
  parse(components).walkDecls(/^animation(?:-duration)?$/, declaration => {
    const { parent } = declaration;
    if (parent?.type !== "rule") return;
    const { selectors, parent: outer } = parent as import("postcss").Rule;
    const reduced = outer?.type === "atrule" && (outer as import("postcss").AtRule).params.includes("prefers-reduced-motion");
    for (const selector of selectors) {
      if (reduced) rested.set(selector, declaration.value);
      else if (declaration.prop === "animation" && declaration.value !== "none") moving.add(selector);
    }
  });
  assert.ok(moving.size > 4);
  for (const selector of moving) assert.equal(rested.get(selector), selector === ".spin" ? "2.4s" : "none", selector);
});
