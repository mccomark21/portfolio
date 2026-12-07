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
The Zod schemas in `src/lib/content/schemas.ts` define each frontmatter and JSON file.
This README does not copy the field lists, because a copy drifts from the schema.
Read the schema for the fields, their types and their defaults.

| Content | Schema |
|---------|--------|
| Posts (`content/posts/*.mdx`) | `PostFrontmatterSchema` |
| Projects (`content/projects/*.mdx`) | `ProjectFrontmatterSchema` |
| Static pages (`content/pages/*.mdx`) | `StaticPageFrontmatterSchema` |
| Skills manifest (`content/skills.json`) | `SkillsManifestSchema` |
| Watched repos (`content/repos.json`) | `ReposManifestSchema` |
| Resume (`content/resume.json`) | `ResumeSchema` |

Run `npm run validate:content` to check the frontmatter and the JSON files against these schemas.

The schemas cannot express these rules:

- The filename is the slug. A project has no `slug` field.
- A post with `published: false` does not show on the site. The default is `false`, so a new post is a draft until you set `published: true`.
- An AI-generated post sets `needsReview: true`. A post that a human wrote sets `needsReview: false`.
- `featured` on a project is a rank from 1 to 5, and each rank is unique. `validate:content` rejects a duplicate rank.
- `links.writeup` on a project is the slug of a post in `content/posts`, not a URL. `validate:content` checks that the post exists.
- A project page holds everything about one project. Write about a project in the body of its project file, not in a post. `validate:content` rejects a post whose `repoUrl` is the `repo` of a project.
- Each static page has its own route file under `src/app/`. For example, `about.mdx` → `/about`.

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

## Releases

The project uses Semantic Versioning. [release-please](https://github.com/googleapis/release-please) makes the versions from the Conventional Commits on `main`.

1. Give each PR a Conventional Commits title, for example `feat: add the archive page` or `fix: correct the nav link`. The `PR title` workflow fails on any other title. A squash merge uses the PR title as the commit message on `main`.
2. After each push to `main`, `.github/workflows/release-please.yml` opens or updates one release PR. That PR sets the next version in `package.json` and `.release-please-manifest.json`, and adds the changes to `CHANGELOG.md`.
3. Review and merge the release PR like any other PR.
4. After that merge, release-please makes the git tag (for example `v0.2.0`) and the GitHub release.

A `feat` commit raises the minor version. A `fix` commit raises the patch version. A breaking change (`feat!:` or a `BREAKING CHANGE:` footer) raises the minor version while the version is below `1.0.0`, and the major version after that. To release `1.0.0`, add a `Release-As: 1.0.0` footer to a commit on `main`.

The release workflow does not deploy. `deploy.yml` deploys each push to `main`, so the merge of a release PR also deploys the site, as any merge does.

The versions start from `0.1.0`, the version in `package.json` when release-please was added. The config is in `release-please-config.json`.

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
