/**
 * Fail the build when a detail page in the export has no metadata.
 *
 * Each page in out/projects/<slug>/ and out/writing/<slug>/ must have a title,
 * a description, an absolute canonical URL that ends with "/", and an absolute
 * og:image URL on SITE_URL. The file that og:image names must exist in out/.
 *
 * The check reads the files that `next build` wrote, so it also catches a
 * route that the build skipped.
 *
 * Run: npm run build. The `postbuild` script runs this check after the build.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { SITE_URL } from "../src/lib/routes.ts";

const OUT_ROOT = path.join(process.cwd(), "out");

/** The folders in out/ that hold one detail page for each subfolder. */
export const DETAIL_ROOTS = ["projects", "writing"];

/** The value of the first attribute `attr` in the tag that matches `tagPattern`. */
function attrOf(html, tagPattern, attr) {
  const tag = html.match(tagPattern)?.[0];
  if (!tag) return null;
  const value = tag.match(new RegExp(` ${attr}="([^"]*)"`))?.[1];
  return value === undefined ? null : value;
}

/** The metadata that a detail page must have, read from its HTML. */
export function readMetadata(html) {
  return {
    title: html.match(/<title>([^<]*)<\/title>/)?.[1] ?? null,
    description: attrOf(html, /<meta name="description"[^>]*>/, "content"),
    canonical: attrOf(html, /<link rel="canonical"[^>]*>/, "href"),
    ogImage: attrOf(html, /<meta property="og:image"[^>]*>/, "content"),
  };
}

/**
 * The problems with the metadata of one detail page. An empty list means the
 * page passes. `fileExists` takes a path relative to out/.
 */
export function findProblems(html, { siteUrl = SITE_URL, fileExists }) {
  const { title, description, canonical, ogImage } = readMetadata(html);
  const problems = [];

  if (!title?.trim()) problems.push("The page has no <title>.");
  if (!description?.trim()) problems.push("The page has no meta description.");

  if (!canonical) {
    problems.push("The page has no canonical URL.");
  } else if (!canonical.startsWith(`${siteUrl}/`) || !canonical.endsWith("/")) {
    problems.push(`The canonical URL must start with ${siteUrl}/ and end with "/". Found: ${canonical}`);
  }

  if (!ogImage) {
    problems.push("The page has no og:image.");
  } else if (!ogImage.startsWith(`${siteUrl}/`)) {
    problems.push(`The og:image URL must start with ${siteUrl}/. Found: ${ogImage}`);
  } else {
    const file = new URL(ogImage).pathname.slice(1);
    if (!fileExists(file)) problems.push(`The og:image file out/${file} does not exist.`);
  }

  return problems;
}

/** Each detail page in the export, as a path relative to out/. */
function detailPages() {
  return DETAIL_ROOTS.flatMap((root) => {
    const dir = path.join(OUT_ROOT, root);
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("__next"))
      .map((entry) => path.posix.join(root, entry.name, "index.html"))
      .filter((page) => fs.existsSync(path.join(OUT_ROOT, page)));
  });
}

function main() {
  if (!fs.existsSync(OUT_ROOT)) {
    console.error("No out/ directory. Run npm run build first.");
    return 1;
  }

  const fileExists = (file) => fs.existsSync(path.join(OUT_ROOT, file));
  const pages = detailPages();
  let failed = 0;

  for (const page of pages) {
    const problems = findProblems(fs.readFileSync(path.join(OUT_ROOT, page), "utf-8"), { fileExists });
    if (problems.length === 0) continue;
    failed += 1;
    console.error(`out/${page}`);
    for (const problem of problems) console.error(`  ${problem}`);
  }

  if (failed > 0) {
    console.error(`\n${failed} of ${pages.length} detail pages have missing or wrong metadata.`);
    return 1;
  }
  console.log(`The metadata of ${pages.length} detail pages is correct.`);
  return 0;
}

// Only run when invoked directly, so the test can import the rules above.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main());
}
