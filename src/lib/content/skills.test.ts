import { test } from "node:test";
import assert from "node:assert/strict";
import { enrichSkills, type SkillPost, type SkillProject } from "./skills.ts";
import type { EnrichedSkillRef } from "./schemas.ts";

const PRODUCTION = { NODE_ENV: "production" };

function post(slug: string, published: boolean, techStack: string[] = []): SkillPost {
  return { slug, frontmatter: { published, techStack } };
}

function project(slug: string, placeholder: boolean, techStack: string[] = []): SkillProject {
  return { slug, frontmatter: { placeholder, techStack } };
}

/** The refs for one skill, named `skill`, with the given raw slugs. */
function refsFor(
  raw: string[],
  posts: SkillPost[],
  projects: SkillProject[],
  env: Record<string, string | undefined> = PRODUCTION,
): EnrichedSkillRef[] {
  const manifest = {
    categories: [{ category: "C", skills: [{ name: "Skill", projects: raw }] }],
  };
  return enrichSkills(manifest, posts, projects, env).categories[0].skills[0].refs;
}

test("a visible project links to /projects/{slug}/", () => {
  assert.deepEqual(refsFor(["real"], [], [project("real", false)]), [
    { kind: "project", slug: "real", href: "/projects/real/" },
  ]);
  assert.deepEqual(refsFor([], [], [project("real", false, ["skill"])]), [
    { kind: "project", slug: "real", href: "/projects/real/" },
  ]);
});

test("a published post links to /writing/{slug}/", () => {
  assert.deepEqual(refsFor(["essay"], [post("essay", true)], []), [
    { kind: "post", slug: "essay", href: "/writing/essay/" },
  ]);
  assert.deepEqual(refsFor([], [post("essay", true, ["SKILL"])], []), [
    { kind: "post", slug: "essay", href: "/writing/essay/" },
  ]);
});

test("an unpublished post does not render as a link", () => {
  assert.deepEqual(refsFor([], [post("draft", false, ["Skill"])], []), []);
  assert.deepEqual(refsFor(["draft"], [post("draft", false)], []), [
    { kind: "unknown", slug: "draft", href: null },
  ]);
});

test("a hidden placeholder project does not render as a link", () => {
  assert.deepEqual(refsFor([], [], [project("fixture", true, ["Skill"])]), []);
  assert.deepEqual(refsFor(["fixture"], [], [project("fixture", true)]), [
    { kind: "unknown", slug: "fixture", href: null },
  ]);
});

test("a placeholder project links when the environment shows placeholders", () => {
  const env = { NODE_ENV: "production", INCLUDE_PLACEHOLDERS: "1" };
  assert.deepEqual(refsFor(["fixture"], [], [project("fixture", true)], env), [
    { kind: "project", slug: "fixture", href: "/projects/fixture/" },
  ]);
});

test("an unknown slug from skills.json does not render as a link", () => {
  assert.deepEqual(refsFor(["missing"], [], []), [
    { kind: "unknown", slug: "missing", href: null },
  ]);
});

test("a raw slug resolves to a visible project before a published post", () => {
  const refs = refsFor(["both"], [post("both", true, ["Skill"])], [project("both", false, ["Skill"])]);
  assert.deepEqual(refs, [{ kind: "project", slug: "both", href: "/projects/both/" }]);
});

test("no linked ref points to a post that is not published", () => {
  const refs = refsFor(
    ["a", "b", "c"],
    [post("a", true, ["Skill"]), post("b", false, ["Skill"]), post("d", false, ["Skill"])],
    [project("c", false), project("e", true, ["Skill"])],
  );
  for (const ref of refs) {
    if (ref.kind === "post") assert.equal(ref.href, `/writing/${ref.slug}/`);
    if (ref.href?.startsWith("/writing/")) assert.equal(ref.slug, "a");
  }
  assert.deepEqual(refs.map((r) => r.slug), ["a", "b", "c"]);
});
