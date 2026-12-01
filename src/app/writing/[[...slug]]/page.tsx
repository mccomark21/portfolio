import { getAllPosts, getPostBySlug } from "@/lib/content/loaders";
import { MDXRemote } from "next-mdx-remote/rsc";
import Link from "next/link";
import { mdxComponents } from "@/components/mdx/MdxComponents";
import { notFound } from "next/navigation";

/**
 * One route for the Writing index and each post.
 *
 * A static export rejects a dynamic route whose generateStaticParams returns
 * no params. This optional catch-all always has the index entry (`slug: []`),
 * so the list is never empty, even when no post is published.
 */

interface Props {
  params: Promise<{ slug?: string[] }>;
}

export const dynamicParams = false;

export async function generateStaticParams() {
  const posts = getAllPosts(true).filter((p) => p.frontmatter.published);
  return [{ slug: [] }, ...posts.map((p) => ({ slug: [p.slug] }))];
}

export default async function WritingPage({ params }: Props) {
  const { slug } = await params;
  if (slug === undefined || slug.length === 0) return <WritingIndex />;
  if (slug.length > 1) notFound();
  return <WritingPost slug={slug[0]} />;
}

function WritingIndex() {
  const posts = getAllPosts();

  return (
    <div>
      <h1 className="text-3xl font-bold text-[var(--color-text-dark)] mb-8">Writing</h1>
      {posts.length === 0 && (
        <p className="text-[var(--color-text-dark)]/80">No posts published yet — check back soon.</p>
      )}
      <div className="space-y-8">
        {posts.map(({ slug, frontmatter }) => (
          <article key={slug} className="border-b border-[var(--color-card-border)] pb-8">
            <Link href={`/writing/${slug}`}>
              <h2 className="text-xl font-semibold text-[var(--color-text-dark)] hover:text-[var(--color-nav)] transition-colors">
                {frontmatter.title}
              </h2>
            </Link>
            <p className="text-[var(--color-text-dark)]/65 text-sm mt-1">{frontmatter.date}</p>
            <p className="text-[var(--color-text-dark)]/85 mt-2">{frontmatter.summary}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {frontmatter.techStack.map((t) => (
                <span
                  key={t}
                  className="text-xs bg-[var(--color-bg-teal)] text-[var(--color-nav)] px-2 py-0.5 rounded-full"
                >
                  {t}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function WritingPost({ slug }: { slug: string }) {
  const post = getPostBySlug(slug);
  if (!post) notFound();

  if (!post.frontmatter.published) notFound();

  return (
    <article className="max-w-2xl mx-auto">
      {post.frontmatter.needsReview && (
        <div className="mb-6 rounded-lg bg-[var(--color-bg-teal)] border border-[var(--color-card-border)] px-4 py-3 text-[var(--color-text-dark)] text-sm">
          ⚠ This post has been flagged for review — content may be outdated.
        </div>
      )}

      <header className="mb-10">
        <h1 className="text-3xl font-bold text-[var(--color-text-dark)] mb-2">{post.frontmatter.title}</h1>
        <p className="text-[var(--color-text-dark)]/65 text-sm">{post.frontmatter.date}</p>
        <p className="text-[var(--color-text-dark)]/85 mt-2">{post.frontmatter.summary}</p>

        <div className="flex flex-wrap gap-2 mt-4">
          {post.frontmatter.techStack.map((t) => (
            <span
              key={t}
              className="text-xs bg-[var(--color-bg-teal)] text-[var(--color-nav)] px-2 py-0.5 rounded-full"
            >
              {t}
            </span>
          ))}
        </div>

        {post.frontmatter.repoUrl && (
          <a
            href={post.frontmatter.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block mt-4 text-sm text-[var(--color-nav)] hover:underline"
          >
            View on GitHub ↗
          </a>
        )}
      </header>

      <div className="prose-zinc">
        <MDXRemote source={post.content} components={mdxComponents} />
      </div>
    </article>
  );
}
