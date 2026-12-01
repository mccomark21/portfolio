import { test } from "node:test";
import assert from "node:assert/strict";
import { describeDuplicate, findDuplicatePosts, normalizeRepo } from "./duplicates.ts";

const PROJECT = {
  file: "content/projects/copilot-bootstrap.mdx",
  frontmatter: { repo: "mccomark21/copilot-bootstrap" },
};

test("normalizeRepo gives a full URL and owner/name the same key", () => {
  assert.equal(normalizeRepo("https://github.com/mccomark21/copilot-bootstrap"), "mccomark21/copilot-bootstrap");
  assert.equal(normalizeRepo("mccomark21/copilot-bootstrap"), "mccomark21/copilot-bootstrap");
  assert.equal(normalizeRepo("https://github.com/McComark21/Copilot-Bootstrap.git/"), "mccomark21/copilot-bootstrap");
  assert.equal(normalizeRepo(""), undefined);
  assert.equal(normalizeRepo(undefined), undefined);
});

test("a post with a full URL and a case difference duplicates the project", () => {
  const post = {
    file: "content/posts/bootstrap-notes.mdx",
    frontmatter: { repoUrl: "https://github.com/McComark21/Copilot-Bootstrap" },
  };

  const duplicates = findDuplicatePosts([post], [PROJECT]);

  assert.deepEqual(duplicates, [
    {
      postFile: "content/posts/bootstrap-notes.mdx",
      projectFile: "content/projects/copilot-bootstrap.mdx",
      repo: "mccomark21/copilot-bootstrap",
    },
  ]);
});

test("the failure names both files and tells the author to use the project body", () => {
  const [duplicate] = findDuplicatePosts(
    [{ file: "content/posts/a.mdx", frontmatter: { repoUrl: "https://github.com/mccomark21/copilot-bootstrap/" } }],
    [PROJECT],
  );

  const message = describeDuplicate(duplicate);
  assert.match(message, /content\/posts\/a\.mdx/);
  assert.match(message, /content\/projects\/copilot-bootstrap\.mdx/);
  assert.match(message, /project body|body of/);
});

test("a post about another repo, or with no repo, passes", () => {
  const posts = [
    { file: "content/posts/other.mdx", frontmatter: { repoUrl: "https://github.com/mccomark21/other" } },
    { file: "content/posts/essay.mdx", frontmatter: {} },
  ];

  assert.deepEqual(findDuplicatePosts(posts, [PROJECT]), []);
});

test("a project with no repo matches no post", () => {
  const posts = [{ file: "content/posts/essay.mdx", frontmatter: {} }];
  assert.deepEqual(findDuplicatePosts(posts, [{ file: "content/projects/x.mdx", frontmatter: {} }]), []);
});
