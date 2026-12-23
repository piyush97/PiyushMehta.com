# piyushmehta.com

Personal portfolio, MDX technical blog, interactive `/lab` explainers, and the grounded **Ask Piyush** streaming assistant built with Astro 7, React 19 islands, and Tailwind CSS v4 on Cloudflare Workers.

[![CI/CD](https://github.com/piyush97/PiyushMehta.com/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/piyush97/PiyushMehta.com/actions/workflows/ci-cd.yml)
[![Release](https://img.shields.io/github/v/release/piyush97/PiyushMehta.com)](https://github.com/piyush97/PiyushMehta.com/releases)

Live: [piyushmehta.com](https://piyushmehta.com) · Ask AI: [/ask](https://piyushmehta.com/ask) · Lab: [/lab](https://piyushmehta.com/lab)

![Homepage of piyushmehta.com showing the navigation bar, evidence-led hero, and typography](https://github.com/piyush97/PiyushMehta.com/releases/download/v5.2.0/v5.2.0-homepage.png)

## Why it exists

This site serves as a public engineering record of architecture decisions, field notes, and interactive explainers rather than a marketing template. Keeping public content build-time and edge-cached absorbs viral article traffic without depending on a runtime database, CMS, or origin fleet.

## Quickstart

Prerequisites: Bun `1.4.0` (`package.json#packageManager`) and Node `>=26.8.1` (`.node-version`).

```bash
git clone https://github.com/piyush97/PiyushMehta.com.git
cd PiyushMehta.com
bun install --frozen-lockfile
cp .env.example .env
bun run dev
```

Open `http://localhost:4321`. See [MAINTAINING.md](MAINTAINING.md) for deployment, newsletter delivery, and the full script list, and [.env.schema](.env.schema) for all Varlock-validated environment variables.

## Architecture & Tradeoffs

- **Build-time pipeline (`scripts/build.mjs`):** runs `varlock codegen`, generates gitignored content artifacts via `scripts/prepare-content.mjs` (post manifest, Ask Piyush search index, post sections, résumé copy), checks blog images (`scripts/verify-blog-images.mjs`), runs `astro build` (prerendered pages, Satori/Resvg OG cards, RSS, sitemap, static `.md` endpoints, `/llms.txt`), generates legacy redirects, verifies OG and discovery output, builds the Pagefind search index (`pagefind --site dist/client`), and runs `scripts/verify-release.mjs`.
- **Runtime Worker (`src/pages/api/`, `src/middleware/`):** handles only dynamic endpoints (`/api/chat`, `/api/contact`, `/api/reactions`, `/api/subscribe`, `/api/conversions`, `/api/csp-report`, and the [`/mcp`](MAINTAINING.md#mcp-endpoint) profile MCP server) backed by Cloudflare Workers AI (with optional Groq fallback), Upstash Redis (rate limits, reaction counters, subscriber set, TTL-cached post summaries), Resend, and Cloudflare Turnstile.
- **Key decision ([ADR-0001](docs/adr/0001-keep-public-content-build-time.md)):** Git and MDX are the single source of truth for public content. Request paths for articles and listings never query Redis or a database, and production deploys use the Astro-generated `dist/server/wrangler.json` via `varlock-wrangler`.
- **Limitation / non-goal:** Publishing or editing an article requires a Git commit and full build/deploy cycle. There is no runtime CMS, user account system, or durable relational database.

License: MIT ([LICENSE](LICENSE))
