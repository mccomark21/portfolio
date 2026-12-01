/**
 * The "Used in" references on /skills.
 *
 * Each reference keeps its kind, post or project, because the two kinds live
 * at different routes. A reference links only to a page that the build makes:
 * a visible project, or a published post. Anything else shows as plain text
 * or drops out, so the page never links to a 404.
 *
 * `env` is a parameter, as in visibility.ts, so the rule can be tested
 * without touching the process. This module reads no files, so Node can
 * import it directly for the tests. getEnrichedSkills() in loaders.ts reads
 * the content and calls enrichSkills().
 */

import type {
  EnrichedSkillRef,
  EnrichedSkillsManifest,
  SkillsManifest,
} from "./schemas.ts";
import { isVisible } from "./visibility.ts";

type Env = Record<string, string | undefined>;

/** The post fields this module needs. A loaded post satisfies it. */
export interface SkillPost {
  slug: string;
  frontmatter: { published: boolean; techStack: string[] };
}

/** The project fields this module needs. A loaded project satisfies it. */
export interface SkillProject {
  slug: string;
  frontmatter: { placeholder: boolean; techStack: string[] };
}

function linkedProject(slug: string): EnrichedSkillRef {
  return { kind: "project", slug, href: `/projects/${slug}/` };
}

function linkedPost(slug: string): EnrichedSkillRef {
  return { kind: "post", slug, href: `/writing/${slug}/` };
}

/**
 * Add the references for each skill to the manifest.
 *
 * - A raw slug from skills.json resolves to a visible project first, then to
 *   a published post. A slug that resolves to neither has kind "unknown" and
 *   no href.
 * - A visible project or a published post whose techStack names the skill
 *   (case-insensitive) gets a reference with a link.
 * - A hidden project or an unpublished post that matches only on techStack
 *   gets no reference.
 *
 * Pass all posts, unpublished ones included, and all projects, hidden
 * placeholders included. This function applies both rules itself.
 * Each slug appears once for each skill. The first reference for a slug wins,
 * in this order: raw slugs, then projects, then posts.
 */
export function enrichSkills(
  manifest: SkillsManifest,
  posts: SkillPost[],
  projects: SkillProject[],
  env: Env,
): EnrichedSkillsManifest {
  const visibleProjects = projects.filter((p) => isVisible(p.frontmatter, env));
  const publishedPosts = posts.filter((p) => p.frontmatter.published);
  const projectSlugs = new Set(visibleProjects.map((p) => p.slug));
  const postSlugs = new Set(publishedPosts.map((p) => p.slug));

  const usesSkill = (techStack: string[], key: string) =>
    techStack.some((tech) => tech.toLowerCase() === key);

  return {
    ...manifest,
    categories: manifest.categories.map((cat) => ({
      ...cat,
      skills: cat.skills.map((skill) => {
        const key = skill.name.toLowerCase();
        const refs = new Map<string, EnrichedSkillRef>();
        const add = (ref: EnrichedSkillRef) => {
          if (!refs.has(ref.slug)) refs.set(ref.slug, ref);
        };

        for (const slug of skill.projects) {
          if (projectSlugs.has(slug)) add(linkedProject(slug));
          else if (postSlugs.has(slug)) add(linkedPost(slug));
          else add({ kind: "unknown", slug, href: null });
        }
        for (const p of visibleProjects) {
          if (usesSkill(p.frontmatter.techStack, key)) add(linkedProject(p.slug));
        }
        for (const p of publishedPosts) {
          if (usesSkill(p.frontmatter.techStack, key)) add(linkedPost(p.slug));
        }

        return { name: skill.name, refs: [...refs.values()] };
      }),
    })),
  };
}
