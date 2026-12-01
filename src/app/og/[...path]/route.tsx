import { getAllPosts, getAllProjects, getPostBySlug, getProjectBySlug } from "@/lib/content/loaders";
import { renderOgImage } from "@/lib/og-image";

/**
 * The OG image of each detail page, written at build time to
 * out/og/projects/<slug>.png and out/og/writing/<slug>.png.
 *
 * Why a route handler, and not the `opengraph-image` file convention:
 * - The convention writes a file named `opengraph-image`, with no extension.
 *   `aws s3 sync` in the deploy gives such a file no image content type.
 * - The Writing route is an optional catch-all. A route segment cannot follow
 *   it, so a post image cannot sit in the post folder.
 *
 * One catch-all for both kinds keeps the param list non-empty while at least
 * one project is visible, even when no post is published.
 * A hidden placeholder project and an unpublished post have no entry here,
 * so they get no image.
 */

export const dynamic = "force-static";
export const dynamicParams = false;

interface Params {
  path: string[];
}

/** The segments of a detail page, from the segments of its image URL. */
function pageSegments(path: string[]): [string, string] | null {
  if (path.length !== 2 || !path[1].endsWith(".png")) return null;
  return [path[0], path[1].slice(0, -".png".length)];
}

/** The path param of an image. It matches ogImagePath() in src/lib/metadata.ts. */
function imageParam(kind: string, slug: string): Params {
  return { path: [kind, `${slug}.png`] };
}

export function generateStaticParams(): Params[] {
  return [
    ...getAllProjects().map((p) => imageParam("projects", p.slug)),
    ...getAllPosts().map((p) => imageParam("writing", p.slug)),
  ];
}

/** The title and the summary of a visible detail page, or null. */
function findPage(kind: string, slug: string) {
  if (kind === "projects") return getProjectBySlug(slug)?.frontmatter ?? null;
  if (kind === "writing") {
    const post = getPostBySlug(slug);
    return post?.frontmatter.published ? post.frontmatter : null;
  }
  return null;
}

export async function GET(_request: Request, { params }: { params: Promise<Params> }) {
  const segments = pageSegments((await params).path);
  const page = segments && findPage(...segments);
  if (!page) return new Response(null, { status: 404 });
  return renderOgImage(page.title, page.summary);
}
