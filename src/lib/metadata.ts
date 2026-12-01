import type { Metadata } from "next";
import { pagePath } from "./routes.ts";

export const OG_IMAGE_SIZE = { width: 1200, height: 630 };

/** The fields of a detail page that its metadata uses. */
export interface DetailPage {
  /** The URL segments after the site root, for example ["projects", "fantasy-hoops-lab"]. */
  segments: string[];
  title: string;
  summary: string;
}

/**
 * The site path of the OG image of a detail page.
 * ["projects", "fantasy-hoops-lab"] gives "/og/projects/fantasy-hoops-lab.png".
 * src/app/og/[...path]/route.tsx writes the file at this path.
 */
export function ogImagePath(segments: string[]): string {
  return `/og/${segments.join("/")}.png`;
}

/** The alt text of an OG image. The image shows only the title and the summary. */
export function ogImageAlt(title: string, summary: string): string {
  return `${title}. ${summary}`;
}

/**
 * The metadata of a project page or a post page.
 *
 * The URLs are relative. The root layout sets `metadataBase`, so Next.js
 * writes them as absolute URLs on SITE_URL.
 */
export function detailMetadata({ segments, title, summary }: DetailPage): Metadata {
  const url = pagePath(...segments);
  const image = {
    url: ogImagePath(segments),
    ...OG_IMAGE_SIZE,
    type: "image/png",
    alt: ogImageAlt(title, summary),
  };
  return {
    title,
    description: summary,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      title,
      description: summary,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: summary,
      images: [image],
    },
  };
}
