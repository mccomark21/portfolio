/**
 * A post must not duplicate a project.
 *
 * A project page holds everything about one project. A post about the same
 * repo puts a second page about that project on the site, so a reader sees
 * the same work twice. scripts/validate-content.mjs imports this rule, so
 * `npm run validate:content` stops a new duplicate post.
 *
 * Posts store `repoUrl` as a full URL. Projects store `repo` as "owner/name".
 * normalizeRepo turns both forms into one key for the comparison.
 *
 * This module reads no files and imports nothing with a path alias. Node can
 * then import it directly, for the tests and for the validation script.
 */

const GITHUB_PREFIX = /^https?:\/\/(www\.)?github\.com\//;

/**
 * One key for a repo: no GitHub URL prefix, no trailing "/", no ".git"
 * suffix, and lower case. Returns undefined for an empty value.
 */
export function normalizeRepo(repo: string | undefined): string | undefined {
  if (repo === undefined) return undefined;
  let key = repo.trim().toLowerCase().replace(GITHUB_PREFIX, "");
  key = key.replace(/\/+$/, "").replace(/\.git$/, "").replace(/\/+$/, "");
  return key === "" ? undefined : key;
}

/** The fields this rule needs from a post. Published or not, each post counts. */
export interface RepoPost {
  file: string;
  frontmatter: { repoUrl?: string };
}

/** The fields this rule needs from a project. */
export interface RepoProject {
  file: string;
  frontmatter: { repo?: string };
}

export interface DuplicatePost {
  postFile: string;
  projectFile: string;
  repo: string;
}

/** Every post whose repo is also the repo of a project. */
export function findDuplicatePosts(
  posts: readonly RepoPost[],
  projects: readonly RepoProject[],
): DuplicatePost[] {
  const projectFileByRepo = new Map<string, string>();
  for (const project of projects) {
    const key = normalizeRepo(project.frontmatter.repo);
    if (key !== undefined && !projectFileByRepo.has(key)) {
      projectFileByRepo.set(key, project.file);
    }
  }

  const duplicates: DuplicatePost[] = [];
  for (const post of posts) {
    const key = normalizeRepo(post.frontmatter.repoUrl);
    if (key === undefined) continue;
    const projectFile = projectFileByRepo.get(key);
    if (projectFile === undefined) continue;
    duplicates.push({ postFile: post.file, projectFile, repo: key });
  }
  return duplicates;
}

/** One line that names both files and tells the author where the prose goes. */
export function describeDuplicate({ postFile, projectFile, repo }: DuplicatePost): string {
  return (
    `The post ${postFile} has the same repo "${repo}" as the project ${projectFile}. ` +
    `A project page holds everything about one project. ` +
    `Put the post prose in the body of ${projectFile}, then delete ${postFile}.`
  );
}
