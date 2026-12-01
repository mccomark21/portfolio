import { test } from "node:test";
import assert from "node:assert/strict";
import { findProblems } from "./check-metadata.mjs";

const SITE = "https://example.com";
const IMAGE = "og/projects/demo.png";

function page({
  title = "<title>Demo</title>",
  description = '<meta name="description" content="A demo project."/>',
  canonical = `<link rel="canonical" href="${SITE}/projects/demo/"/>`,
  ogImage = `<meta property="og:image" content="${SITE}/${IMAGE}"/>`,
} = {}) {
  return `<html><head>${title}${description}${canonical}${ogImage}</head></html>`;
}

const check = (html, files = [IMAGE]) =>
  findProblems(html, { siteUrl: SITE, fileExists: (file) => files.includes(file) });

test("a page with a title, a description and an OG image passes", () => {
  assert.deepEqual(check(page()), []);
});

test("a page with no title fails", () => {
  assert.deepEqual(check(page({ title: "" })), ["The page has no <title>."]);
});

test("a page with no description fails", () => {
  assert.deepEqual(check(page({ description: "" })), ["The page has no meta description."]);
});

test("a page with no OG image fails", () => {
  assert.deepEqual(check(page({ ogImage: "" })), ["The page has no og:image."]);
});

test("a page whose OG image file is not in the export fails", () => {
  assert.deepEqual(check(page(), []), [`The og:image file out/${IMAGE} does not exist.`]);
});

test("a relative OG image URL fails", () => {
  const ogImage = `<meta property="og:image" content="/${IMAGE}"/>`;
  assert.equal(check(page({ ogImage })).length, 1);
});

test("a canonical URL with no trailing slash fails", () => {
  const canonical = `<link rel="canonical" href="${SITE}/projects/demo"/>`;
  assert.equal(check(page({ canonical })).length, 1);
});
