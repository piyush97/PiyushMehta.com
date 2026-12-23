# Maintaining piyushmehta.com

Astro 7, TypeScript 7, React 19 islands and Tailwind CSS 4 on Cloudflare Workers.
Most pages are prerendered; API routes and runtime-bound pages execute in the Worker.

## Local development

Use the Bun version in `package.json#packageManager` and Node version in `.node-version`.
`bun.lock` is the dependency lockfile.

```bash
bun install --frozen-lockfile
bun run dev
bun run preview
```

## Checks and tests

```bash
bun run check        # Astro sync, Varlock codegen, format/lint/type checks
bun run lint
bun run format
bun run test:unit
bun run build
bun run check:release
bunx playwright test --project=chromium
bun run test         # unit tests, then the Playwright suite
```

The build runs `scripts/build.mjs`: environment types, content artifacts
(`scripts/prepare-content.mjs`), blog image reference checks, Astro, legacy
redirects, OG and discovery checks, Pagefind and release validation.

`scripts/prepare-content.mjs` regenerates every content-derived file from
`src/content`: the published-post manifest, the Ask Piyush index, post sections,
`public/_chat/` and `public/resume.pdf`. These files are gitignored. `dev`,
`start`, `check`, `test:unit` and `build` run it first, so never commit them.

Blog images live only under `public/blog/<slug>/` and MDX references them as
`/blog/<slug>/...`. `bun run check:images` fails on relative, missing or
oversized (over 300 KiB) references. Feeds and sitemaps are Astro build outputs.
`src/assets/resume.pdf` is the canonical résumé; run `bun run resume:generate`
only after changing its source.

Unit tests use Bun's runner for the `node:test` files in `tests/*.test.ts`.
Playwright runs `*.spec.ts`. Do not substitute `bun build` for `bun run build`.

## Dependency updates

Dependabot is the only dependency updater. `.github/dependabot.yml` schedules
Bun-compatible `npm` and `github-actions` updates for Monday at 06:00 UTC.
Minor/patch package updates share the `bun-minor-patch` group; major updates stay
separate. Each ecosystem permits five open PRs.

The former bulk `bun update` workflow was removed: its write-capable token and
`GITHUB_TOKEN` PRs bypassed the intended PR-triggered validation path.

Review updates against `bun run check`, unit tests, the build and relevant E2E
coverage. Inspect major updates separately. Keep workflow actions SHA-pinned.
The `vite` override selects Vite+'s matching core; change it with Vite+ itself.

## Stale policy

`.github/workflows/stale.yml` labels issues after 60 days and PRs after 30 days.
Neither is automatically closed. Dependency PRs are exempt. Comment to reactivate.

## Environment and abuse limits

`.env.schema` defines the public/server environment contract. Regenerate
`src/varlock.env.d.ts` with `bunx varlock codegen` or `bun run check`; do not edit it.
Keep secrets in local ignored env files or Cloudflare Variables and Secrets, never
in commits or diagnostic payloads.

Contact requires a Turnstile proof with action `contact-form`, an exact hostname,
a per-IP limit and a 30-message daily site cap. Chat proofs use `chat-session`;
the actions are not interchangeable. IPv6 rate/session identities use a /64.
Missing limiter configuration, Redis errors and SDK timeout results fail closed.
The public Turnstile key is runtime-bound; GET `/api/chat/session` returns only
that public key. Contact submits JSON only after verification.

`/stats` requires HTTP Basic authentication with a password of at least 32 random
characters and applies a five-attempt/ten-minute address limit. Rotate its password
after any suspected exposure. Cloudflare log/trace sampling is 10%; retention is a
provider setting, not a Wrangler retention field.

## MCP endpoint

`POST /mcp` serves the public profile MCP server (Streamable HTTP, stateless) from
`src/pages/mcp.ts` and `src/utils/mcp/`. It reads GitHub live and this deployment's own
`/rss.xml` through the `ASSETS` binding. Optional runtime bindings: `GITHUB_TOKEN` (raises the
GitHub rate limit), `GITHUB_LOGIN` (default `piyush97`) and `BLOG_RSS` (overrides the feed URL).
Plain `GET` returns a JSON hint; `GET` with `Accept: text/event-stream` returns 405, which tells
MCP clients there is no stream to reconnect to. Edit the curated decisions in
`src/utils/mcp/data.ts`.

[`/mcp/play`](https://piyushmehta.com/mcp/play) (`src/pages/mcp/play.astro`) is a prerendered page
that calls four of the tools from the browser and lists install commands. It reads the
`structuredContent` keys `hits`, `decisions` and `repos`, so update it when those change.

Ask Piyush has an "Attach my MCP" checkbox (default on; `localStorage` stores `0`
when it is off). When on, `/api/chat` sends `mcp: true`; `src/utils/chat/mcp-context.ts`
then grounds the answer in the same live sources as `/mcp` — `src/utils/mcp/sources.ts`
(GitHub REST + RSS, 5-minute per-isolate cache) and the curated `DECISIONS` —
called in-process, never by HTTP round-trip, and capped at 8k chars. A failure, or
a source slower than 2.5 seconds, falls back to the BM25-only path and logs
`mcp_context_error`. The selector routes by intent
(profile / repos / posts / decisions); the prompt asks for a citation from the
MCP block when the block answers the question.

## Release verification

1. Use a dedicated GitButler branch. Preserve other agents' working changes.
2. Run `bun run check`, `bun run test:unit`, `bun run build` and `bun run check:release`.
3. Run relevant Chromium tests, including discovery against the compiled Worker.
4. Publish only approved branches. Open a draft PR when requested; require CI.
5. Cloudflare Workers Builds deploys `main` with `dist/server/wrangler.json`.
6. Verify the deployed site, discovery, one article and the relevant API flow.

```bash
PLAYWRIGHT_BASE_URL=https://piyushmehta.com bunx playwright test tests/portfolio-smoke.spec.ts --project=chromium --grep 'security discovery'
```

Manual `bun run deploy` rejects tracked, staged and untracked source changes both
before and after the build. Git command failures also block it. Do not bypass the
guard or upload `dist/server/` as public static assets. GitHub Actions does not need
a production deployment token; Workers Builds uses its installed GitHub App.

## Newsletter

Readers subscribe with `SubscribeForm.astro`. The flow is double opt-in:

1. `POST /api/subscribe` checks origin, rate limits (3 per hour per IP, 2 per day per address, 50 per day overall) and Turnstile, then emails a signed confirm link through Resend. It answers the same way for new and already-subscribed addresses.
2. `GET /api/subscribe/confirm?token=...` verifies the token (48 hour expiry) and shows a confirm button, so mail scanners that prefetch links cannot subscribe anyone. `POST` adds the lowercased address to the Upstash Redis set `newsletter:subscribers`.
3. Every post email carries a signed unsubscribe link and `List-Unsubscribe` headers. `GET /api/subscribe/unsubscribe` only shows a button; `POST` removes the address.

Storage is the Redis set, not a Resend Audience, so no new Resend API surface is used. Application logs never print addresses, but the confirm and unsubscribe tokens carry the address base64url-encoded in the query string, so request URLs in Worker invocation logs can be decoded to one.

Required runtime bindings: `RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `TURNSTILE_SECRET_KEY`, `PUBLIC_TURNSTILE_SITE_KEY`, Upstash Redis, and `NEWSLETTER_SIGNING_SECRET` (32+ random characters). The endpoint returns 503 if any are missing. Rotating the signing secret invalidates outstanding confirm and unsubscribe links.

### Sending a new post

The script never runs on deploy. It is a dry run unless `--send` is passed.

```bash
bunx varlock run -- bun scripts/send-new-post.mjs <post-slug>          # counts only
bunx varlock run -- bun scripts/send-new-post.mjs <post-slug> --send   # delivers
```

Run it after the post is live. It refuses drafts, skips addresses already mailed for that slug (Redis set `newsletter:sent:<slug>`, which expires 30 days after the last send), and prints counts only. Rerun the same command to retry failed deliveries.

In CI, run the `Newsletter` workflow with `slug` (the post directory) and `send` on.

## Ownership

Maintainer: Piyush Mehta (`piyush97`). Use the contributing guide and PR template
for review expectations. Production settings, credential rotation and media
removal require the maintainer's approval and verification.
