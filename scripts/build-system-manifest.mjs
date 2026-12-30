#!/usr/bin/env node

import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_PATH = join(PROJECT_ROOT, 'src', 'data', 'system-manifest.json');

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function resolveGitSha() {
  try {
    return (
      execSync('git rev-parse --short HEAD', {
        cwd: PROJECT_ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim() || 'dev'
    );
  } catch {
    return 'dev';
  }
}

function countPattern(filePath, pattern) {
  if (!existsSync(filePath)) return 0;
  const text = readFileSync(filePath, 'utf8');
  return (text.match(pattern) ?? []).length;
}

const pkg = readJson(join(PROJECT_ROOT, 'package.json'), {});
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const publishedSlugs = readJson(join(PROJECT_ROOT, 'src', 'data', 'published-post-slugs.json'), []);

const labDemos = countPattern(join(PROJECT_ROOT, 'src', 'data', 'lab.ts'), /postSlug:\s*'/g);
const caseStudies = (() => {
  const path = join(PROJECT_ROOT, 'src', 'data', 'portfolio.ts');
  if (!existsSync(path)) return 0;
  const text = readFileSync(path, 'utf8');
  const section = text.match(/export const caseStudies:[\s\S]*?\n\];/)?.[0] ?? '';
  return (section.match(/^\s{2}\{\n\s{4}title:\s*'/gm) ?? []).length;
})();
const evalCases = countPattern(
  join(PROJECT_ROOT, 'evals', 'promptfooconfig.yaml'),
  /^\s*-\s+vars:/gm,
);

const cleanVersion = (raw) => (typeof raw === 'string' ? raw.replace(/^[^\d]*/, '') : 'unknown');

const manifest = {
  buildSha: resolveGitSha(),
  builtAt: new Date().toISOString(),
  astroVersion: cleanVersion(deps.astro),
  reactVersion: cleanVersion(deps.react),
  tailwindVersion: cleanVersion(deps.tailwindcss),
  publishedPosts: Array.isArray(publishedSlugs) ? publishedSlugs.length : 0,
  labDemos,
  caseStudies,
  evalCases,
  gates: [
    'vp check (Oxlint + Oxfmt + Astro strict TS)',
    'verify-blog-images.mjs',
    'verify-og.mjs (1200x630 Satori/Resvg)',
    'verify-discovery.mjs (sitemap, RSS, robots)',
    'verify-release.mjs (CSP, headers, Worker <= 2.5 MB)',
    'Playwright E2E + Axe-core WCAG 2.1 AA',
    'Promptfoo grounded RAG evals',
  ],
};

writeFileSync(OUT_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  `✅ Wrote: system manifest (${manifest.buildSha}, ${manifest.publishedPosts} posts, ${manifest.labDemos} labs, ${manifest.evalCases} evals)`,
);
