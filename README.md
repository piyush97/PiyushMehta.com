# piyushmehta.com

Personal portfolio, technical blog, interactive `/lab`, and **Ask Piyush** — a streaming AI assistant grounded in published work and writing. Built with Astro 7, React 19, and Tailwind CSS v4, deployed on Cloudflare Workers.

[![CI/CD](https://github.com/piyush97/PiyushMehta.com/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/piyush97/PiyushMehta.com/actions/workflows/ci-cd.yml)
[![CodeQL](https://github.com/piyush97/PiyushMehta.com/actions/workflows/codeql-analysis.yml/badge.svg?branch=main)](https://github.com/piyush97/PiyushMehta.com/actions/workflows/codeql-analysis.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/piyush97/PiyushMehta.com)](https://github.com/piyush97/PiyushMehta.com/releases)

**Live:** [piyushmehta.com](https://piyushmehta.com) · **Ask AI:** [Ask Piyush](https://piyushmehta.com/ask) · **Lab:** [Interactive Demos](https://piyushmehta.com/lab) · **Write-up:** [I moved this site from Vercel to Cloudflare. Here is what broke.](https://piyushmehta.com/blog/vercel-to-cloudflare-migration)

![Homepage of piyushmehta.com showing the slim navigation bar, evidence-led hero, and typography](https://github.com/piyush97/PiyushMehta.com/releases/download/v5.2.0/v5.2.0-homepage.png)

## Tour

| Command palette (`⌘K` / `/`) | Article reading & **Ask this note** |
|---|---|
| ![Command palette showing live Pagefind full-text results with keyboard selection](https://github.com/piyush97/PiyushMehta.com/releases/download/v5.2.0/v5.2.0-command-palette.png) | ![Article reading view with build-time code chrome and the post-scoped Ask this note drawer](https://github.com/piyush97/PiyushMehta.com/releases/download/v5.2.0/v5.2.0-article-ask-panel.png) |
| **Standalone `/lab` explainer (light theme)** | **Writing archive & Saved bookmarks** |
| ![Interactive OpenSSH musl bypass explainer in /lab rendered in light theme](https://github.com/piyush97/PiyushMehta.com/releases/download/v5.2.0/v5.2.0-lab-light-mode.png) | ![Writing index showing Saved bookmark filtering and inline Full-text search trigger](https://github.com/piyush97/PiyushMehta.com/releases/download/v5.2.0/v5.2.0-writing-saved.png) |

## Showcase: Ask Piyush

https://github.com/user-attachments/assets/fd7e6887-5e55-4f94-9c36-89b9be29672a

22-second showcase with music: ask AI, follow the sources, and explore the technical writing. The AI interaction is illustrative.

Music: [“Motivator”](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100803) by Kevin MacLeod (incompetech.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); trimmed, faded, and mixed.

[Try Ask Piyush →](https://piyushmehta.com/ask) Ask “What does Piyush do at Tundra?” or explore projects, writing, and experience. Answers stream from the Worker, draw from published site content, and link back to source pages.

- **Grounded retrieval:** a build-time index draws from field notes, case studies, and résumé/portfolio facts. The assistant is scoped to questions about Piyush.
- **Cloudflare Workers AI:** `@cf/cloudflare/clef-flash` classifies scope before `@cf/ibm-granite/granite-4.0-h-micro` streams answers. Groq is an optional fallback.
- **Signed follow-up context:** each complete answer is HMAC-signed with its question (2-hour expiry, network-bound, server-verified) so `/ask` resolves follow-up questions across turns without trusting forgeable client history.
- **Opt-in OpenUI Cards:** visitors on `/ask` can toggle **Cards** (`@openuidev/lang-core` and `@openuidev/react-lang`) for structured `Answer`, `Fact`, `Bullet`, and `Link` responses with automatic Markdown fallback.
- **Post-scoped Ask this note panel:** every article provides a right-docked drawer (bottom sheet on mobile) with a multi-turn thread, **Stop** and **Clear** controls, opt-in **Summarize this note**, collapsible section prompts, and `/ask#q=...` handoff.
- **Safeguards and evals:** Turnstile verification, IP-bound sessions, Upstash rate and budget limits, output guards, and 56 live-model eval cases (`evals/` and `scripts/chat-live-eval.ts`).

## Features

- **Command palette (`⌘K` / `/`)** — Pagefind static full-text search with arrow-key traversal across live results and commands, dynamic **Ask Piyush** (`/ask#q=...`) bridge, inline trigger on `/blog`, and suggested matches on 404.
- **Interactive `/lab`** — 8 standalone interactive explainers (`/lab/<slug>`) with iframe embeds (`/lab/embed/<slug>`) and versioned OG cards (`/lab/og/<key>.png`).
- **Zero-CLS article chrome and bookmarks** — build-time `.code-block` language bars + Copy buttons and SVG `.heading-anchor` links (`src/utils/rehype-article-chrome.mjs`), dual-theme Shiki syntax highlighting, post series rails, and `localStorage` bookmarks wired to a **Saved** filter chip on `/blog`.
- **Light and dark themes** — `professional-light` and `professional-dark`, applied before first paint via `public/scripts/theme-init.js` following `prefers-color-scheme`.
- **Per-case project pages** — `/projects` index linking to dedicated `/projects/<slug>` case studies with previous/next navigation.
- **Reactions, most-read, and subscribe** — Upstash Redis-backed reactions, edge-cached `MostRead` server island, double opt-in email subscription (`/api/subscribe`) via Resend, and anonymous conversion totals on `/stats`.
- **Discovery and feeds** — build-time Satori + `@resvg/resvg-js` OG images, JSON-LD structured data, full-HTML RSS (`@astrojs/rss`), custom `sitemap.xml` endpoint, static Markdown (`/blog/<slug>.md`), and `/llms.txt`.
- **Security and cross-browser CI** — Astro hash-based CSP with `/api/csp-report`, RFC 9116 `security.txt`, Varlock secret scanning, `agentgate` PR gate, and Playwright E2E across Chromium, WebKit, and Mobile Safari with dual-theme `axe-core` audits.

## Stack

| Layer | Technology |
|---|---|
| Framework | [Astro 7](https://astro.build/) — Cloudflare adapter |
| UI | [React 19](https://react.dev/) — interactive islands |
| Styling | [Tailwind CSS v4](https://tailwindcss.com/) — via `@tailwindcss/vite` |
| Language | TypeScript 7 |
| Content | MDX + Shiki + `rehype-article-chrome` |
| Search | [Pagefind](https://pagefind.app/) — static full-text search |
| Ask AI | [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) + [OpenUI Lang](https://openui.com/) |
| Email | [Resend](https://resend.com/) — contact form + double opt-in subscribe |
| Rate limiting | [Upstash Redis](https://upstash.com/) — serverless Redis |
| Monitoring | [Sentry](https://sentry.io/) — errors + performance |
| Analytics | Cloudflare Workers Observability |
| Env management | [varlock](https://varlock.dev/) — schema validation + secret scanning |
| Code quality | [Vite+](https://viteplus.dev/) — Oxfmt + Oxlint + type checks |
| Testing | [Playwright](https://playwright.dev/) (Chromium, WebKit, Mobile Safari) + `axe-core` |
| Deployment | [Cloudflare Workers](https://workers.cloudflare.com/) — Static Assets + API routes |
| Package manager | [Bun](https://bun.sh/) |

## Local development

**Prerequisites:** Node.js `26.8.1` (see `.node-version`), Bun `1.4.0` (see `package.json`).

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/piyush97/PiyushMehta.com.git
   cd PiyushMehta.com
   bun install --frozen-lockfile
   ```

2. Create a local environment file from the template:

   ```bash
   cp .env.example .env
   ```

3. Start the development server:

   ```bash
   bun run dev
   ```

   Open `http://localhost:4321` in your browser.

## Environment variables

All variables are documented in [`.env.schema`](.env.schema) with types, sensitivity markers, and descriptions. `varlock` validates them on every dev and build startup.

| Variable | Required | Purpose |
|---|---|---|
| `RESEND_API_KEY` | Production | Contact form and subscription email delivery |
| `CONTACT_FROM_EMAIL` / `CONTACT_TO_EMAIL` | Optional | Sender and recipient addresses for contact emails |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Production for forms/reactions/chat | Rate limiting, reaction counters, and subscriber sets |
| `PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Production for Ask Piyush | Cloudflare Turnstile widget and server verification |
| `CHAT_SESSION_SECRET` | Production for Ask Piyush | HMAC secret for chat sessions and follow-up context |
| `GROQ_API_KEY` | Optional | Fallback LLM provider when Workers AI quota is exhausted |
| `NEWSLETTER_SIGNING_SECRET` | Production for subscribe | HMAC secret for confirm and unsubscribe tokens |
| `STATS_PASSWORD` | Production for `/stats` | HTTP Basic password protecting private conversion totals |
| `PUBLIC_SENTRY_DSN` / `SENTRY_DSN` | Optional | Client and server error tracking |
| `SENTRY_AUTH_TOKEN` | Build-time | Sourcemap upload to Sentry |
| `GOOGLE_SITE_VERIFICATION` | Optional | Build-time Search Console meta verification token |
| `GITHUB_TOKEN` | Optional | GitHub project showcase |

## Scripts

```bash
bun run dev                     # Dev server (runs prepare:content first)
bun run build                   # Production build pipeline (see scripts/build.mjs)
bun run preview                 # Run the production build in the local Workers runtime
bun run deploy                  # Clean-check, build, and deploy with varlock-wrangler

bun run lint                    # Oxlint via Vite+
bun run lint:fix                # Oxlint auto-fix via Vite+
bun run format                  # Oxfmt via Vite+
bun run check                   # Content prep, Astro sync, varlock codegen, Vite+ check
bun run check:clean             # Fail on uncommitted or untracked changes
bun run check:release           # Verify generated Worker/static release artifacts
bun run check:production-env    # Validate production env bindings via varlock
bun run ci                      # Read-only Vite+ check for CI
bun run doctor                  # Run react-doctor static analysis

bun run test                    # Unit tests, then Playwright E2E tests
bun run test:unit               # Content prep + Bun unit tests
bun run test:smoke              # Portfolio smoke tests
bun run test:headed             # Playwright tests in headed mode
bun run test:ui                 # Playwright UI mode

bun run eval                    # Promptfoo evaluation suite
bun run eval:live               # Live-model chat evaluation harness
bun run prepare:content         # Regenerate gitignored content artifacts
bun run check:images            # Verify blog image references under public/blog/
bun run resume:generate         # Regenerate résumé PDF from source
bun run generate:social-preview # Render .github/social-preview.png
```

## Project structure

```text
.
├── .env.schema                 # Env var schema (varlock)
├── astro.config.mjs            # Astro + unified rehype config
├── evals/                      # Ask Piyush Promptfoo eval suite
├── lefthook.yml                # Pre-commit hooks (Vite+, react-doctor, varlock)
├── public/
│   ├── blog/                   # Post-local images (public/blog/<slug>/)
│   └── scripts/                # Pre-paint theme initialization
├── scripts/                    # Build, content-prep, eval, and release checks
├── src/
│   ├── components/             # Astro UI and React interactive islands
│   ├── content/blog/           # MDX blog posts
│   ├── data/                   # Typed portfolio, lab, and generated JSON data
│   ├── layouts/Layout.astro    # Root layout, SEO, theme, ClientRouter
│   ├── middleware/             # Request security and CSP headers
│   ├── pages/
│   │   ├── api/                # chat, contact, conversions, csp-report, reactions, subscribe
│   │   ├── blog/               # Blog posts + static .md endpoints
│   │   ├── lab/                # Standalone demos, embeds, and lab OG cards
│   │   ├── projects/           # Dedicated case study pages
│   │   ├── ask.astro           # Ask Piyush assistant
│   │   ├── llms.txt.ts         # LLM discovery index
│   │   ├── search.astro        # Full-text search page
│   │   └── stats.astro         # Private conversion dashboard
│   ├── styles/                 # Global styles, theme tokens, typography
│   └── utils/                  # rehype-article-chrome, OG cards, chat, security
└── tests/                      # Bun unit tests and Playwright E2E specs
```

## Blog post frontmatter

```yaml
---
title: "Post Title"
description: "Post description"
date: 2026-01-15
updatedDate: 2026-02-01         # optional
author: "Piyush Mehta"
tags: ["react", "typescript"]
series: "Series Name"           # optional
seriesOrder: 1                  # optional
featuredImage: true             # set false to hide hero card above prose
image:
  url: "/blog/post-slug/images/cover.png"
  alt: "Cover image description"
---
```

Post images live only under `public/blog/<slug>/` and are referenced as `/blog/<slug>/...`. Run `bun run check:images` to verify all references.

## Deployment

Deploys to Cloudflare Workers with `bun run deploy`. Varlock uploads sensitive values as Cloudflare secrets and non-sensitive values as Worker variables.

- **Build command:** `bun run build`
- **Output:** `dist/client` static assets plus `dist/server` Worker modules

**Release contract:** the target deployment uses the generated `dist/server/wrangler.json` and serves only `dist/client` as public assets. Deploy and version uploads must go through `varlock-wrangler`, which injects the Varlock environment binding the generated Worker requires at startup; raw `wrangler` commands are not the production path. The versioned résumé asset is copied before Astro builds, so `dist/client/resume.pdf` is present without requiring Chromium in Workers Builds. Do not deploy the root `./dist` directory as a public asset root.

The production configuration uses only Workers Free products: Static Assets, lightweight API routes, custom domains, and included observability. Social cards and images are generated at build time rather than using Cloudflare Images or runtime rasterization.

### Cloudflare Workers Builds

Cloudflare's GitHub App owns deployment. Pull requests and non-production branches upload preview versions; pushes to `main` deploy production after the Cloudflare build succeeds. GitHub Actions remains the independent code-quality and build-verification gate and does not deploy.

Recommended Cloudflare build settings:

- Production branch: `main`
- Build command: `bun run check && bun run build`
- Deploy command: `bun run check:production-env && bunx varlock-wrangler deploy --config dist/server/wrangler.json`
- Version command: `bun run check:production-env && bunx varlock-wrangler versions upload --config dist/server/wrangler.json`
- Root directory: `/`
- Non-production branch builds: enabled
- Build cache: enabled

Runtime credentials remain in the Worker's Variables and Secrets settings; they are not stored in GitHub Actions.

Ask Piyush, newsletter subscription, and `/stats` require `PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `CHAT_SESSION_SECRET`, `NEWSLETTER_SIGNING_SECRET`, `STATS_PASSWORD`, and the Upstash bindings. Provide these to the Cloudflare build/deploy environment so `varlock-wrangler` includes them in its environment binding. The Turnstile widget must allow `piyushmehta.com`; generate secrets with `openssl rand -base64 32`. The public site key resolves at runtime, so a credential-free build does not permanently disable the page. Workers AI uses the `AI` binding in `wrangler.jsonc`; `GROQ_API_KEY` is an optional fallback.

## Contributing

Contributions are welcome! PRs are reviewed and validated by CI.

- **Install with Bun** — this repo uses [Bun](https://bun.sh/) exclusively (`bun@1.4.0`): `bun install --frozen-lockfile`
- **Run the dev server** — `bun run dev` → `http://localhost:4321`
- **Build locally** — `bun run build` runs the repository build pipeline; inspect `scripts/build.mjs` for required release outputs
- **Follow the existing style** — Vite+ (Oxfmt + Oxlint), `react-doctor`, and `varlock` secret scanning are enforced via pre-commit hooks; run `bun run check` before pushing
- **PRs welcome** — keep changes scoped, update `README.md` if behavior changes, and make sure tests pass (`bun run test`)

```bash
git checkout -b feature/your-feature
# make changes
git commit -m "feat: description"   # triggers Vite+, react-doctor, and varlock pre-commit hooks
git push origin feature/your-feature
# open PR → CI validates checks and the production build
```

## Support / Sponsor

If you find this project useful, consider sponsoring:

[💖 Sponsor Piyush on GitHub Sponsors](https://github.com/sponsors/piyush97)

## License

MIT — see [LICENSE](LICENSE)

---

[piyushmehta.com](https://piyushmehta.com) · [@piyush97](https://github.com/piyush97) · [LinkedIn](https://linkedin.com/in/piyush24) · [X](https://twitter.com/piyushmehtas)
