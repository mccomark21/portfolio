import { test } from "node:test";
import assert from "node:assert/strict";
import { navRoutes } from "./routes.ts";

const labels = (count: number) => navRoutes(count).map((route) => route.label);

test("the nav hides Writing when no post is published", () => {
  assert.deepEqual(labels(0), ["Projects", "Resume", "About"]);
});

test("the nav shows Writing when one post is published", () => {
  assert.deepEqual(labels(1), ["Projects", "Writing", "Resume", "About"]);
});
