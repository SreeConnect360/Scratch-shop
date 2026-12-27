import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { durations, easings, isThrownAway, SPRING_CURVES, toCssEasing } from "@/lib/motion";

const css = readFileSync("src/styles/motion.css", "utf8");

test("scripts and styles use the same speeds and curves", () => {
  for (const [name, ms] of Object.entries(durations)) assert.match(css, new RegExp(`--motion-${name}: ${ms}ms;`));
  for (const name of ["enter", "settle", "exit"] as const) assert.ok(css.includes(`--motion-${name}: ${toCssEasing(easings[name])};`), name);
  for (const curve of Object.values(SPRING_CURVES)) assert.ok(css.includes(curve));
});

test("every speed answers within 500 ms", () => {
  assert.ok(Object.values(durations).every((ms) => ms >= 100 && ms <= 500));
});

test("a sheet closes when thrown or pulled far, and springs back otherwise", () => {
  assert.equal(isThrownAway(20, 900, 400), true);
  assert.equal(isThrownAway(200, 0, 400), true);
  assert.equal(isThrownAway(60, 100, 400), false);
});
