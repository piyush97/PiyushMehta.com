#!/usr/bin/env node
/**
 * Build orchestrator for piyushmehta.com
 * Runs pipeline steps sequentially with proper error handling.
 * Usage: node scripts/build.mjs
 */

import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

const SEP = '─'.repeat(50);

// A release must be built from a fresh output tree. Stale artifacts must never
// make a failed or partial build look deployable.
rmSync(resolve(process.cwd(), 'dist'), { recursive: true, force: true });

function step(name, cmd, opts = {}) {
  console.log(`\n${SEP}\n🔨 ${name}\n${SEP}`);
  try {
    execSync(cmd, { stdio: 'inherit', ...opts });
    console.log(`✅ ${name} — OK`);
  } catch (e) {
    console.error(`❌ ${name} — FAILED (exit ${e.status})`);
    if (opts.optional) {
      console.warn('   (optional — continuing)');
    } else {
      process.exit(1);
    }
  }
}

// 1. Type generation
step('Type generation', 'bunx varlock codegen');

// 2. Generate the published post manifest used by runtime APIs.
step('Published post manifest', 'node scripts/generate-post-manifest.mjs');

// 2b/2c. Build the Ask Piyush retrieval index and gate the section-aware note corpus. When
//     RUST_CONTENT_INDEX_BIN points at the prebuilt `content-index` binary, a single optional pass
//     enumerates the posts once and produces both artifacts; otherwise the legacy Node paths run.
if (process.env.RUST_CONTENT_INDEX_BIN) {
  step('Content index (Rust)', 'node scripts/build-content-index.mjs --check-sections');
} else {
  step('Chat index', 'node scripts/build-chat-index.mjs');

  // Gate the section-aware note corpus for post-scoped Ask (ADR-0004): fail unless the committed
  //     src/data/post-sections.json is byte-identical to what the published MDX produces. Regenerate
  //     with `bun run build:post-sections` (dev and start do it automatically).
  step('Post sections', 'node scripts/build-post-sections.mjs --check');
}

// 2d. Emit static chat index and per-slug post sections into public/_chat/.
step('Chat static assets', 'node scripts/build-chat-assets.mjs');

// 3. Verify blog images are migrated (read-only; a build never rewrites MDX sources).
step('Image migration', 'node scripts/migrate-images-to-public.mjs --verify');

// 4. Copy the versioned resume asset before Astro copies public/ into dist/client.
step('Resume PDF asset', 'node scripts/copy-resume-pdf.mjs');

// 5. Main Astro build
step('Astro build', 'astro build', {
  env: { ...process.env, FORCE_COLOR: '1' },
});

// 6. Rescue legacy mixed-case blog URLs (must run after the Astro build copies public/_redirects
//    into dist/client/, and before deploy — see scripts/generate-legacy-redirects.mjs)
step('Legacy blog redirects', 'bun scripts/generate-legacy-redirects.mjs');

// 7. Fail the build if any og:image/twitter:image/JSON-LD image reference is missing, wrong
//    size, or looks like the blank-fallback card — see scripts/verify-og.mjs
step('OG image coverage check', 'node scripts/verify-og.mjs');

step('Search discovery check', 'node scripts/verify-discovery.mjs');

// 8. Required post-build scripts
step('Pagefind search index', 'pagefind --site dist/client');
step('Release artifact checks', 'node scripts/verify-release.mjs');

console.log(`\n🎉 Build complete`);
