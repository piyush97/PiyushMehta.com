#!/usr/bin/env node

import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slug as githubSlug } from 'github-slugger';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = join(PROJECT_ROOT, 'src', 'content', 'blog');
const SLUGS_PATH = join(PROJECT_ROOT, 'src', 'data', 'published-post-slugs.json');
const TITLES_PATH = join(PROJECT_ROOT, 'src', 'data', 'published-post-titles.json');

function parseFrontmatter(mdxPath) {
  const source = readFileSync(mdxPath, 'utf8');
  const frontmatter = source.match(/^---\s*\n([\s\S]*?)\n---/)?.[1] ?? '';
  const draft = /^draft\s*:\s*true\s*$/m.test(frontmatter);
  const titleMatch = frontmatter.match(/^title\s*:\s*(.+?)\s*$/m);
  let title = '';
  if (titleMatch) {
    const raw = titleMatch[1].trim();
    if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
      title = raw.slice(1, -1).replaceAll("''", "'");
    } else if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
      try {
        title = JSON.parse(raw);
      } catch {
        title = raw.slice(1, -1);
      }
    } else {
      title = raw;
    }
  }
  return { draft, title };
}

function buildManifest() {
  return readdirSync(CONTENT_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      // Keep the runtime allowlist aligned with the content loader, which accepts both extensions.
      const postPath = ['index.mdx', 'index.md']
        .map((fileName) => join(CONTENT_DIR, entry.name, fileName))
        .find((filePath) => existsSync(filePath));
      if (!postPath) return [];
      const { draft, title } = parseFrontmatter(postPath);
      if (draft) return [];
      // Astro's glob loader derives collection slugs with github-slugger, so the
      // allowlist must use the same canonical (case-folded) slug space.
      return [{ slug: githubSlug(entry.name), title: title || entry.name }];
    })
    .sort((left, right) => left.slug.localeCompare(right.slug));
}

function readCurrent(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

function writeAtomically(outputPath, content) {
  const tempDir = mkdtempSync(join(dirname(outputPath), '.published-post-manifest-'));
  const tempPath = join(tempDir, basename(outputPath));

  try {
    writeFileSync(tempPath, content, { flag: 'wx' });
    renameSync(tempPath, outputPath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

const entries = buildManifest();
const slugsManifest = `${JSON.stringify(
  entries.map((entry) => entry.slug),
  null,
  2,
)}\n`;
const titlesManifest = `${JSON.stringify(
  Object.fromEntries(entries.map((entry) => [entry.slug, entry.title])),
  null,
  2,
)}\n`;

const checkOnly = process.argv.includes('--check');
const slugsStale = readCurrent(SLUGS_PATH) !== slugsManifest;
const titlesStale = readCurrent(TITLES_PATH) !== titlesManifest;

if (checkOnly) {
  if (slugsStale || titlesStale) {
    console.error('Published post manifest is stale. Run `bun run generate:posts`.');
    process.exitCode = 1;
  } else {
    console.log(`✅ Published post manifest is current (${entries.length} posts)`);
  }
} else if (slugsStale || titlesStale) {
  if (slugsStale) writeAtomically(SLUGS_PATH, slugsManifest);
  if (titlesStale) writeAtomically(TITLES_PATH, titlesManifest);
  console.log(`✅ Wrote published post manifest (${entries.length} posts)`);
} else {
  console.log(`✅ Published post manifest is current (${entries.length} posts)`);
}
