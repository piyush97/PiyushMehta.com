#!/usr/bin/env node
/**
 * Blog images live only in public/blog/<slug>/... and are referenced by absolute
 * /blog/... URLs from MDX (frontmatter, Markdown images and <img src>). This read-only
 * check fails when a post references a relative image path, a missing file, or a
 * raster image over 300 KiB.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CONTENT_DIR = join(ROOT, 'src', 'content', 'blog');
const PUBLIC_DIR = join(ROOT, 'public');
const MAX_BYTES = 300 * 1024;
const IMAGE = String.raw`[^\s"'()<>]+\.(?:png|jpe?g|webp|avif|gif|svg)`;
const ABSOLUTE = new RegExp(String.raw`(/blog/${IMAGE})`, 'gi');
const RELATIVE = new RegExp(String.raw`(?:\]\(|src=["']|url:\s*["']?)(\.{1,2}/${IMAGE})`, 'gi');

const problems = [];
let checked = 0;
for (const entry of readdirSync(CONTENT_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = ['index.mdx', 'index.md']
    .map((name) => join(CONTENT_DIR, entry.name, name))
    .find(existsSync);
  if (!file) continue;
  const source = readFileSync(file, 'utf8');
  const where = `src/content/blog/${entry.name}`;

  for (const [, ref] of source.matchAll(RELATIVE))
    problems.push(`${where}: relative image path ${ref} (use /blog/<slug>/...)`);

  for (const ref of new Set(Array.from(source.matchAll(ABSOLUTE), (m) => m[1]))) {
    checked++;
    const target = join(PUBLIC_DIR, decodeURI(ref));
    if (!existsSync(target)) problems.push(`${where}: missing public${ref}`);
    else if (statSync(target).size > MAX_BYTES)
      problems.push(`${where}: public${ref} exceeds 300 KiB`);
  }
}

if (problems.length > 0) {
  console.error(`❌ Blog image problems (${problems.length}):`);
  for (const problem of problems) console.error(`   - ${problem}`);
  process.exit(1);
}
console.log(`✅ Blog images OK (${checked} references)`);
