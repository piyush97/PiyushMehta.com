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

// 2. Generate every content-derived artifact (post manifest, Ask Piyush index and post
//    sections, static chat assets, résumé copy) from src/content. These are gitignored, so a
//    build always uses data that matches the published MDX.
step('Content artifacts', 'node scripts/prepare-content.mjs');

// 2b. Keep public/_headers CSP lines synced with src/utils/csp-policy.mjs
step('Sync CSP headers', 'node scripts/sync-headers.mjs');

// 3. Blog images live only in public/blog/; fail on relative, missing, or oversized references.
step('Blog image references', 'node scripts/verify-blog-images.mjs');

// 4. Main Astro build
step('Astro build', 'astro build', {
  env: { ...process.env, FORCE_COLOR: '1' },
});

// 5. Rescue legacy mixed-case blog URLs (must run after the Astro build copies public/_redirects
//    into dist/client/, and before deploy — see scripts/generate-legacy-redirects.mjs)
step('Legacy blog redirects', 'bun scripts/generate-legacy-redirects.mjs');

// 6. Fail the build if any og:image/twitter:image/JSON-LD image reference is missing, wrong
//    size, or looks like the blank-fallback card — see scripts/verify-og.mjs
step('OG image coverage check', 'node scripts/verify-og.mjs');

// 7. Fail the build if search discovery surfaces are incomplete.
step('Search discovery check', 'node scripts/verify-discovery.mjs');

// 8. Required post-build scripts
step('Pagefind search index', 'pagefind --site dist/client');
step('Release artifact checks', 'node scripts/verify-release.mjs');

console.log(`\n🎉 Build complete`);
