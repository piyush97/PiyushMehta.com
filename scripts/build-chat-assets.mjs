#!/usr/bin/env node
/**
 * Emits static chat assets under public/_chat/ from src/data/chat-index.json
 * and src/data/post-sections.json so the Worker loads them from ASSETS on
 * demand instead of bundling ~1.5MB of JSON into server JavaScript.
 *
 * Usage: node scripts/build-chat-assets.mjs
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHAT_INDEX = join(ROOT, 'src', 'data', 'chat-index.json');
const POST_SECTIONS = join(ROOT, 'src', 'data', 'post-sections.json');
const OUT_DIR = join(ROOT, 'public', '_chat');
const POSTS_DIR = join(OUT_DIR, 'posts');

mkdirSync(POSTS_DIR, { recursive: true });

const indexData = JSON.parse(readFileSync(CHAT_INDEX, 'utf8'));
writeFileSync(join(OUT_DIR, 'index.json'), JSON.stringify(indexData));

const sectionsData = JSON.parse(readFileSync(POST_SECTIONS, 'utf8'));
const posts = sectionsData?.posts ?? {};
const expectedFiles = new Set();

for (const [slug, note] of Object.entries(posts)) {
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error(`Unexpected post slug in post-sections.json: ${slug}`);
  }
  const fileName = `${slug}.json`;
  expectedFiles.add(fileName);
  writeFileSync(join(POSTS_DIR, fileName), JSON.stringify(note));
}

if (existsSync(POSTS_DIR)) {
  for (const entry of readdirSync(POSTS_DIR)) {
    if (!expectedFiles.has(entry)) {
      rmSync(join(POSTS_DIR, entry), { force: true });
    }
  }
}

console.log(`✅ Built static chat assets (1 index, ${expectedFiles.size} post notes)`);
