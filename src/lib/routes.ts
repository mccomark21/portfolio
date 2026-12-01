/**
 * Single source of truth for site-level constants.
 * layout.tsx, any future sitemap, robots, or breadcrumb module should import from here.
 * Adding a new route: add one entry to NAV_ROUTES — nothing else required.
 */

export interface NavRoute {
  href: string;
  label: string;
}

export const NAV_ROUTES: NavRoute[] = [
  { href: "/projects", label: "Projects" },
  { href: "/writing", label: "Writing" },
  { href: "/resume", label: "Resume" },
  { href: "/about", label: "About" },
];

const WRITING_HREF = "/writing";

/**
 * The nav routes to render. Writing shows only when at least one post is
 * published, so the nav does not lead to an empty page. The /writing route
 * still builds and shows its empty state.
 */
export function navRoutes(publishedPostCount: number): NavRoute[] {
  if (publishedPostCount > 0) return NAV_ROUTES;
  return NAV_ROUTES.filter((route) => route.href !== WRITING_HREF);
}

/**
 * Contact links. The site publishes no email address and has no contact form.
 * The footer and /about render these links.
 */
export const SOCIAL_LINKS: NavRoute[] = [
  { href: "https://www.linkedin.com/in/markmccomiskey", label: "LinkedIn" },
  { href: "https://github.com/mccomark21", label: "GitHub" },
];

/**
 * The origin of the live site, with no trailing slash. The default of
 * `domain_name` in infra/site/variables.tf is the same domain.
 * layout.tsx sets `metadataBase` from it, so each relative URL in a meta tag
 * resolves to an absolute URL on this origin.
 */
export const SITE_URL = "https://markmccomiskey.com";

/**
 * The path of a page, in the form the static export writes.
 * next.config.ts sets `trailingSlash: true`, so every page path ends with "/".
 */
export function pagePath(...segments: string[]): string {
  return `/${segments.join("/")}/`;
}

export const SITE_METADATA = {
  title: "Portfolio",
  description: "Personal portfolio — projects, writing, and more.",
};
