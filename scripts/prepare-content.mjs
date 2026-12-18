#!/usr/bin/env node
/**
 * Generates every content-derived artifact the app, type checks and tests read:
 *   src/data/published-post-{slugs,titles}.json  (published post manifest)
 *   src/data/chat-index.json                     (Ask Piyush BM25 index)
 *   src/data/post-sections.json                  (post-scoped Ask corpus, ADR-0004)
 *   public/_chat/                                (static chat assets served from ASSETS)
 *   public/resume.pdf                            (versioned résumé copy)
 *
 * These files are gitignored and always rebuilt from src/content, so they cannot drift.
 * dev, start, check, test:unit and build all run this first.
 */
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = dirname(fileURLToPath(import.meta.url));
const STEPS = [
  'generate-post-manifest.mjs',
  'build-system-manifest.mjs',
  'build-chat-index.mjs',
  'build-post-sections.mjs',
  'build-chat-assets.mjs',
  'copy-resume-pdf.mjs',
];

for (const step of STEPS) {
  execFileSync(process.execPath, [join(SCRIPTS, step)], { stdio: 'inherit' });
}
