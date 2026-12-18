# PROJECT KNOWLEDGE BASE

**Generated:** 2026-09-28
**Commit:** 713b091
**Branch:** main

## OVERVIEW
Personal portfolio and technical blog built with Astro server output on Cloudflare Workers, strict TypeScript, React islands, MDX, and Tailwind CSS v4. Core services: Resend, Upstash Redis, Satori/Resvg, Sentry, and Pagefind.

## STRUCTURE
```text
.
├── src/
│   ├── components/  # Shared Astro UI and React article demos
│   ├── content/blog/ # MDX posts and post-local images
│   ├── data/         # Typed portfolio content
│   ├── middleware/   # Active request security middleware
│   ├── pages/        # Static pages, feeds, APIs, social images
│   ├── scripts/      # Browser behavior
│   ├── styles/       # Tailwind entry, tokens, themes
│   └── utils/        # Contact, SEO, social-card logic
├── scripts/          # Build, image migration, PDF operations
├── tests/            # Playwright E2E and focused unit tests
└── public/           # Static assets and blog images (public/blog/<slug>/)
```

## WHERE TO LOOK
| Task | Location | Notes |
|---|---|---|
| Shared components and React demos | `src/components/` | Component guide: `src/components/AGENTS.md` |
| Routes, feeds, runtime endpoints | `src/pages/` | Route guide: `src/pages/AGENTS.md` |
| Blog schema and listing | `src/content.config.ts`, `src/pages/blog.astro` | Posts at `src/content/blog/<slug>/index.mdx` |
| Portfolio data | `src/data/portfolio.ts` | Active project data source |
| Shared shell and browser lifecycle | `src/layouts/Layout.astro` | Navigation, SEO, theme, ClientRouter |
| Contact and reactions | `src/pages/api/contact.ts`, `src/pages/api/reactions.ts` | Resend and Redis |
| Security headers | `src/middleware/security.ts` | Composed by `src/middleware/index.ts` |
| Build pipeline | `scripts/build.mjs` | Varlock, content artifacts, image checks, Astro, Pagefind |
| Content artifacts | `scripts/prepare-content.mjs` | Gitignored `src/data/*.json`, `public/_chat/`, `public/resume.pdf` |
| Env contract | `.env.schema` | Runtime callsites are authoritative |

## CODE MAP
LSP workspace queries were unavailable during guide generation; no reference counts asserted.
| Symbol / surface | Type | Location | Refs | Role |
|---|---|---|---|---|
| `Layout` | Astro layout | `src/layouts/Layout.astro` | — | Shared page shell |
| `blog` collection | Content collection | `src/content.config.ts` | — | Blog schema |
| `GET` / `POST` | API handlers | `src/pages/api/` | — | Runtime endpoints |
| `security` | Middleware | `src/middleware/security.ts` | — | Active response security |
| `build` | Script pipeline | `scripts/build.mjs` | — | Production build orchestration |

## CONVENTIONS
- Use Astro for server-rendered UI; add React islands only when interaction warrants it.
- For transition-aware browser behavior, initialize on `astro:page-load`.
- Keep API validation early; return explicit `Response` objects and preserve route-specific failure behavior.
- Prefer narrow dependency injection (`_fetch: typeof fetch = fetch`) over global containers.
- `.env.schema` plus runtime callsites define env requirements; examples may be stale.
- Blog images live only in `public/blog/<slug>/`; MDX references them as `/blog/<slug>/...` (never relative paths). `bun run check:images` verifies.
- `src/data/{chat-index,post-sections,published-post-*}.json` are generated and gitignored; run `bun run prepare:content` instead of editing or committing them.
- Regenerate `src/varlock.env.d.ts` through `bun run check` or `bunx varlock codegen`.

## ANTI-PATTERNS (THIS PROJECT)
- Do not edit generated/ignored output in `dist/`, `.wrangler/`, `.astro/`, Playwright report/result directories, or `public/resume.pdf`.
- Do not use `bun build` for project scripts; it invokes Bun's bundler. `bun run test:unit` deliberately uses Bun's test runner for the `node:test` files in `tests/*.test.ts`.
- `bun run test` runs unit tests, then Playwright (`*.spec.ts` only). CI gates on Chromium, WebKit, and mobile Safari.

## UNIQUE STYLES
- Vite+ (`vp`) provides Oxlint/Oxfmt; no ESLint, Prettier, or Biome.
- TypeScript uses Astro strict mode; tests are excluded from formatter/linter.
- Blog post routes filter `draft: true` entries in `getStaticPaths`; drafts are not directly generated.
- Most pages are prerendered; API routes execute in the Worker.

## COMMANDS
```bash
bun install --frozen-lockfile
bun run dev
bun run check
bun run lint
bun run format
bun run build
bun run preview
bun run test        # unit tests, then all Playwright specs
bun run test:unit
bun run test:smoke
bunx playwright test tests/<name>.spec.ts --project=chromium
bun run resume:generate  # after résumé source changes
```

## NOTES
- Package manager is Bun (`bun@1.4.0`); Node engine requirement is `>=26.8.1`.
- Résumé source is `src/assets/resume.pdf`.
- `src/pages/blog/[slug].astro` excludes drafts when generating routes; do not claim draft routes are emitted.

## Anti-Slop Rules

Follow `DESIGN.md` for all UI work and `bun run lint:docs` (configured via `.vale.ini` and `styles/AntiSlop/`) for documentation.

### Banned UI Patterns
- **No decorative gradients:** No purple/indigo or ambient `linear-gradient` / `radial-gradient` page or card washes, and no `background-clip: text` gradient headings.
- **No glowing borders or heavy shadows:** Use flat surfaces with `1px solid var(--color-card-border)` hairlines, never `box-shadow` glows.
- **No unnecessary glassmorphism:** Do not add `backdrop-filter` / `backdrop-blur` to cards, navbars, or overlays.
- **No SaaS boilerplate layouts:** Never use centered marketing heroes over 3-column icon-in-tinted-circle feature grids or uniform rounded marketing cards.
- **No decorative emojis or raw palette colors:** Do not put emojis in buttons, headings, or nav labels; use semantic tokens from `src/styles/themes.css` and monochrome SVGs only where they aid scanning.
- **Direct copy:** State what a control or panel does; avoid hype.

### Banned README & Docs Patterns
- **No emoji headings or decorative badges:** Keep `#` headings emoji-free and limit `README.md` to at most 2 functional badges (CI/release).
- **No boilerplate sections or filler lists:** Do not add generic bold-lead feature lists or solo-repo `Contributing`, `Roadmap`, or `Acknowledgments` sections.
- **No banned LLM filler words:** `scripts/lint-docs.mjs` and `styles/AntiSlop/Buzzwords.yml` reject `comprehensive`, `seamless`, `robust`, `cutting-edge`, `delve`, `leverage`, `empower`, `supercharge`, `revolutionize`, `elevate`, `game-changer`, `effortless`, and `unlock`.
