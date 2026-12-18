#!/usr/bin/env node
/**
 * Deterministic documentation linter for README.md and docs/**\/*.md.
 * Runs Vale when installed, and always enforces AntiSlop rules:
 * - 0 banned filler buzzwords
 * - 0 emoji-prefixed Markdown headings
 * - <= 2 badges and 0 decorative emojis in README.md
 */

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const BANNED_BUZZWORDS =
  /\b(comprehensive|seamless|robust|cutting-edge|delve|leverage|empower|supercharge|revolutionize|elevate|game-changer|effortless|unlock)\b/gi;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const BADGE_RE = /!\[[^\]]*\]\([^)]*(?:img\.shields\.io|badge\.svg)[^)]*\)/gi;

function collectMarkdownFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectMarkdownFiles(fullPath, out);
    } else if (entry.endsWith('.md')) {
      out.push(fullPath);
    }
  }
  return out;
}

function hasVale() {
  try {
    execFileSync('vale', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const root = process.cwd();
const files = [join(root, 'README.md'), ...collectMarkdownFiles(join(root, 'docs'))];
const errors = [];

if (hasVale()) {
  try {
    execFileSync('vale', ['README.md', 'docs'], { stdio: 'inherit' });
  } catch {
    errors.push('vale reported one or more errors.');
  }
}

for (const file of files) {
  const rel = relative(root, file);
  const content = readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    if (/^\s*#{1,6}\s+/.test(line) && EMOJI_RE.test(line)) {
      errors.push(`${rel}:${i + 1}: emoji in Markdown heading: ${line.trim()}`);
    }

    const buzzMatches = line.match(BANNED_BUZZWORDS);
    if (buzzMatches) {
      errors.push(`${rel}:${i + 1}: banned buzzword (${buzzMatches.join(', ')})`);
    }

    if (rel === 'README.md' && EMOJI_RE.test(line)) {
      errors.push(`${rel}:${i + 1}: decorative emoji in README.md`);
    }
  }

  if (rel === 'README.md') {
    const badges = content.match(BADGE_RE) ?? [];
    if (badges.length > 2) {
      errors.push(`README.md: found ${badges.length} badges (max 2 allowed)`);
    }
  }
}

if (errors.length > 0) {
  console.error('lint:docs failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`lint:docs passed (${files.length} Markdown files checked).`);
