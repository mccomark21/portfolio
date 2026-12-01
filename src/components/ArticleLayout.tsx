import type { ReactNode } from "react";

interface Props {
  /** The content of the `<header>`. */
  header: ReactNode;
  /** The article body, after the header. */
  children: ReactNode;
  /** Optional content before the header, for example a review notice. */
  notice?: ReactNode;
}

/** The shell of a detail page: a centered article with a header and a body. */
export default function ArticleLayout({ header, children, notice }: Props) {
  return (
    <article className="max-w-2xl mx-auto">
      {notice}
      <header className="mb-10">{header}</header>
      {children}
    </article>
  );
}
