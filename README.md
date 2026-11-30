# portfolio

A Next.js portfolio site showcasing projects, write-ups, and professional information. Built with MDX for dynamic content and Tailwind CSS for styling. Deployed as a static site to AWS S3 and CloudFront.

## Tech Stack

- **Framework**: Next.js 16.2.4
- **Runtime**: React 19 with React DOM 19
- **Styling**: Tailwind CSS v4 (with PostCSS)
- **Content**: MDX (via next-mdx-remote v6)
- **Code Highlighting**: Shiki v4
- **Validation**: Zod v4
- **Type Safety**: TypeScript v5
- **Linting**: ESLint v9

## Project Structure

```
src/
  app/                    # App Router pages
    page.tsx            # Home page
    layout.tsx          # Root layout with navigation
    about/page.tsx      # About page (education, interests, contact)
    writing/page.tsx    # Writing index
    writing/[slug]/page.tsx # Post detail
    resume/page.tsx     # Resume page
    skills/page.tsx     # Skills page
  components/
    NavLinks.tsx        # Navigation component
    ProjectCard.tsx     # Project card component
    mdx/
      CodeBlock.tsx     # Syntax-highlighted code blocks
      MdxComponents.tsx # MDX component overrides
  lib/
    content/
      loaders.ts        # Content loading functions
      schemas.ts        # Zod schemas for frontmatter
      skills.ts         # Skills data utilities
    highlight.ts        # Shiki highlighting setup
content/
  pages/                # Static pages
    about.mdx           # About, with Education and Interests sections
  posts/                # Posts, served at /writing/[slug]
  projects/             # Project cards (portfolio items)
  skills.json          # Skills manifest
  repos.json           # Watched repositories manifest
```

## Content Model

All content uses frontmatter (YAML) for metadata and MDX for body content.

### Posts (`content/posts/*.mdx`)

```yaml
---
title: "Post Title"
date: "YYYY-MM-DD"
summary: "Brief description"
repoUrl: "https://..."           # Optional
techStack: ["Tech", "Stack"]      # Optional array
published: true                    # Required; hides unpublished posts
needsReview: false                # Optional review flag
---
```

### Projects (`content/projects/*.mdx`)

The filename is the slug. The frontmatter has no `slug` field.
`ProjectFrontmatterSchema` in `src/lib/content/schemas.ts` is the source of truth.

```yaml
---
title: "Project Name"             # Required
summary: "One-line summary"       # Required; layer 1 of the project page
status: "shipped"                 # Required; "shipped" or "exploration"
featured: 1                       # Optional; unique integer rank from 1 to 5.
                                  # validate:content rejects a duplicate rank.
                                  # Absent means the project shows in the archive only.
placeholder: false                # Optional; default false
repo: "owner/name"                # Optional
role: "Role on the project"       # Optional
period:                           # Optional
  start: "2024-01"                # Required inside period
  end: null                       # Optional; default null. null means the work is still open.
metrics:                          # Optional; default []
  - label: "Metric name"
    value: "Metric value"
links:                            # Optional; default {}
  demo: "https://..."             # Optional; a URL
  writeup: "related-post-slug"    # Optional; a slug in content/posts, not a URL
tags: ["data-analysis"]           # Optional; default []. Each item is
                                  # "data-analysis", "application" or "model".
techStack: ["Tech", "Stack"]      # Optional; default []
---
```

### Static Pages (`content/pages/*.mdx`)

```yaml
---
title: "Page Title"
---
```

Each page has its own route file under `src/app/`:
- `about.mdx` → `/about`

### Skills Manifest (`content/skills.json`)

```json
{
  "generatedAt": "ISO 8601 timestamp",
  "categories": [
    {
      "category": "Category Name",
      "skills": [
        {
          "name": "Skill Name",
          "projects": ["project-slug-1", "project-slug-2"]
        }
      ]
    }
  ]
}
```

## npm Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Start dev server (http://localhost:3000) |
| `npm run build` | Build static export to `out/` directory |
| `npm start` | Start production server |
| `npm run lint` | Run ESLint checks |
| `npm run typecheck` | Run the TypeScript compiler with no output (`tsc --noEmit`) |
| `npm run validate:content` | Validate content schemas |

## Local Development

### Setup

```bash
npm install
npm run dev
```

Visit http://localhost:3000.

### Validate Content

```bash
npm run validate:content
```

Validates all MDX files against Zod schemas. Run before committing content changes.

## Agent Workflow Skills

This repository includes [mattpocock/skills](https://github.com/mattpocock/skills) as a git submodule at `vendor/mattpocock-skills` to support codebase organization and workflow automation.

### First-Time Setup

In your coding agent, run:

```text
/setup-matt-pocock-skills
```

When prompted, choose `GitHub Issues` as the issue tracker.

### Useful Commands

- `/tdd`
- `/diagnose`
- `/triage`
- `/zoom-out`

### VS Code Prompt Wrappers (Local)

This repo vendors the skill source files, but VS Code Copilot command prompts are discovered from your user prompts folder.

Create wrappers in:

- `C:\Users\<you>\AppData\Roaming\Code\User\prompts`

This machine is configured with:

- `improve-codebase-architecture.prompt.md`
- `setup-matt-pocock-skills.prompt.md`

If prompt commands do not appear immediately, reload the VS Code window.

### Submodule Maintenance

Clone with submodules:

```bash
git clone --recurse-submodules <repo-url>
```

If you already cloned without submodules:

```bash
git submodule update --init --recursive
```

Update to latest upstream skills:

```bash
git submodule update --remote vendor/mattpocock-skills
```

## Build & Deployment

### Static Export

The site is built as a static export:

```bash
npm run build
```

Output is written to `out/` directory.

### AWS Deployment

The workflow `.github/workflows/deploy.yml` deploys the site to AWS S3 and CloudFront.
It runs on each push to `main` and on a manual dispatch.

1. The workflow builds the static export to `out/` and checks it for placeholder content.
2. The workflow builds the resume PDF into `out/`.
3. The workflow gets a GitHub OIDC token and assumes the `portfolio-deploy` IAM role. The repo stores no AWS key.
4. The workflow syncs `out/` to the S3 bucket.
5. The workflow invalidates the CloudFront cache.

The role, the bucket and the distribution come from the Terraform in `infra/bootstrap` and `infra/site`.
Read `deploy.yml` and `infra/` for their values.

The build targets the root of a domain, because `basePath` is `""`.

### Configuration

Key settings in `next.config.ts`:

- `output: "export"` — Static export mode
- `basePath: ""` — Root-relative asset paths, for a custom domain
- `images.unoptimized: true` — Required for static export
- `trailingSlash: true` — Consistent URL routing

## Fonts

The site uses Google Fonts:

- **Body**: DM Sans
- **Headings**: Playfair Display

Fonts are loaded via `next/font/google` in `src/app/layout.tsx`.

## Navigation

Main navigation is defined in `src/app/layout.tsx` and includes links to:
- Blog
- Skills
- About
- Education
- Interests
- Resume