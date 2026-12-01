import fs from "fs";
import path from "path";
import matter from "gray-matter";
import {
  PostFrontmatterSchema,
  ProjectFrontmatterSchema,
  StaticPageFrontmatterSchema,
  SkillsManifestSchema,
  ReposManifestSchema,
  ResumeSchema,
  type PostFrontmatter,
  type Resume,
  type ProjectFrontmatter,
  type StaticPageFrontmatter,
  type SkillsManifest,
  type WatchedRepo,
  type EnrichedSkillsManifest,
} from "./schemas";
import { isVisible } from "./visibility";
import { enrichSkills } from "./skills";
import { assertUniqueRanks, selectFeatured } from "./featured";

const CONTENT_ROOT = path.join(process.cwd(), "content");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toSlug(filename: string): string {
  return filename.replace(/\.mdx?$/, "");
}

function readMdxDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".mdx") || f.endsWith(".md"))
    .sort();
}

// ---------------------------------------------------------------------------
// Blog posts
// ---------------------------------------------------------------------------

export interface PostMeta {
  slug: string;
  frontmatter: PostFrontmatter;
}

export interface Post extends PostMeta {
  content: string;
}

export function getAllPosts(includeUnpublished = false): PostMeta[] {
  const dir = path.join(CONTENT_ROOT, "posts");
  return readMdxDir(dir)
    .map((file) => {
      const raw = fs.readFileSync(path.join(dir, file), "utf-8");
      const { data } = matter(raw);
      const frontmatter = PostFrontmatterSchema.parse(data);
      return { slug: toSlug(file), frontmatter };
    })
    .filter((p) => includeUnpublished || p.frontmatter.published)
    .sort(
      (a, b) =>
        new Date(b.frontmatter.date).getTime() -
        new Date(a.frontmatter.date).getTime()
    );
}

export function getPostBySlug(slug: string): Post | null {
  const filePath = path.join(CONTENT_ROOT, "posts", `${slug}.mdx`);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf-8");
  const { data, content } = matter(raw);
  return { slug, frontmatter: PostFrontmatterSchema.parse(data), content };
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export interface ProjectMeta {
  slug: string;
  frontmatter: ProjectFrontmatter;
}

export interface Project extends ProjectMeta {
  content: string;
}

/** Every project on disk, hidden placeholders included. */
function readAllProjects(): ProjectMeta[] {
  const dir = path.join(CONTENT_ROOT, "projects");
  return readMdxDir(dir).map((file) => {
    const raw = fs.readFileSync(path.join(dir, file), "utf-8");
    const { data } = matter(raw);
    return { slug: toSlug(file), frontmatter: ProjectFrontmatterSchema.parse(data) };
  });
}

export function getAllProjects(): ProjectMeta[] {
  return readAllProjects().filter((p) => isVisible(p.frontmatter));
}

/**
 * The home page's featured set, in rank order, at most FEATURED_CAP.
 *
 * The rank check covers every project on disk, as validate-content.mjs does.
 * A hidden placeholder that shares a rank with a real project still fails the
 * build, because INCLUDE_PLACEHOLDERS=1 would make that collision visible.
 */
export function getFeaturedProjects(): ProjectMeta[] {
  const all = readAllProjects();
  assertUniqueRanks(all);
  return selectFeatured(all.filter((p) => isVisible(p.frontmatter)));
}

/**
 * The skills manifest with the "Used in" references for each skill.
 * It passes every post and every project on disk, because enrichSkills()
 * applies the published and visibility rules itself.
 */
export function getEnrichedSkills(): EnrichedSkillsManifest {
  return enrichSkills(getSkillsManifest(), getAllPosts(true), readAllProjects(), process.env);
}

export function getProjectBySlug(slug: string): Project | null {
  const filePath = path.join(CONTENT_ROOT, "projects", `${slug}.mdx`);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf-8");
  const { data, content } = matter(raw);
  const frontmatter = ProjectFrontmatterSchema.parse(data);

  // A hidden placeholder reads as absent, so the page 404s rather than
  // rendering fixture content at a real URL.
  if (!isVisible(frontmatter)) return null;

  return { slug, frontmatter, content };
}

// ---------------------------------------------------------------------------
// Static pages
// ---------------------------------------------------------------------------

export interface StaticPage {
  frontmatter: StaticPageFrontmatter;
  content: string;
}

export function getStaticPage(name: string): StaticPage | null {
  const filePath = path.join(CONTENT_ROOT, "pages", `${name}.mdx`);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf-8");
  const { data, content } = matter(raw);
  return { frontmatter: StaticPageFrontmatterSchema.parse(data), content };
}

// ---------------------------------------------------------------------------
// Skills manifest
// ---------------------------------------------------------------------------

export function getSkillsManifest(): SkillsManifest {
  const filePath = path.join(CONTENT_ROOT, "skills.json");
  const raw = fs.readFileSync(filePath, "utf-8");
  return SkillsManifestSchema.parse(JSON.parse(raw));
}

// ---------------------------------------------------------------------------
// Resume
// ---------------------------------------------------------------------------

/** The resume with every hidden placeholder removed. */
export interface VisibleResume extends Omit<Resume, "contact" | "lookingFor"> {
  contact: Resume["contact"] | null;
  lookingFor: Resume["lookingFor"] | null;
}

export function getResume(): VisibleResume {
  const filePath = path.join(CONTENT_ROOT, "resume.json");
  const raw = fs.readFileSync(filePath, "utf-8");
  const resume = ResumeSchema.parse(JSON.parse(raw));

  // The same rule as the projects. A hidden placeholder reads as absent.
  return {
    ...resume,
    contact: isVisible(resume.contact) ? resume.contact : null,
    lookingFor: isVisible(resume.lookingFor) ? resume.lookingFor : null,
    roles: resume.roles.filter((r) => isVisible(r)),
    education: resume.education.filter((e) => isVisible(e)),
    skills: resume.skills.filter((s) => isVisible(s)),
  };
}

// ---------------------------------------------------------------------------
// Watched repos
// ---------------------------------------------------------------------------

export function getWatchedRepos(): WatchedRepo[] {
  const filePath = path.join(CONTENT_ROOT, "repos.json");
  const raw = fs.readFileSync(filePath, "utf-8");
  return ReposManifestSchema.parse(JSON.parse(raw));
}
