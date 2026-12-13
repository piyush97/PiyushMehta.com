#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const REQUIRED_CLIENT_FILES = [
  'index.html',
  'ask/index.html',
  'rss.xml',
  'sitemap.xml',
  'robots.txt',
  'llms.txt',
  '.well-known/security.txt',
  'search/index.html',
  'pagefind/pagefind-entry.json',
  'pagefind/pagefind-ui.js',
  'pagefind/pagefind-ui.css',
  'resume.pdf',
  '_headers',
  '_redirects',
  '_chat/index.json',
  'og/default.png',
];

const SERVER_ONLY_CLIENT_PATHS = ['entry.mjs', 'wrangler.json', 'chunks', '.prerender'];

function addError(errors, message) {
  errors.push(message);
}

function collectSourceMaps(directory, root = directory) {
  const maps = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      maps.push(...collectSourceMaps(entryPath, root));
    } else if (entry.name.endsWith('.map')) {
      maps.push(relative(root, entryPath));
    }
  }
  return maps;
}

/** Workers Free allows 3MB compressed; keep headroom for the post-sections corpus (ADR-0004). */
export const MAX_SERVER_GZIP_BYTES = 2.5 * 1024 * 1024;

function gzippedServerBytes(directory) {
  let total = 0;
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && /\.(?:m?js|wasm)$/.test(entry.name))
      total += gzipSync(readFileSync(join(entry.parentPath, entry.name))).length;
  }
  return total;
}

function isDirectory(path) {
  try {
    return readdirSync(path).length >= 0;
  } catch {
    return false;
  }
}

function verifyHeaders(clientDir, errors) {
  const headersPath = join(clientDir, '_headers');
  if (!existsSync(headersPath)) {
    addError(errors, 'Static asset headers file is missing: dist/client/_headers');
    return;
  }

  const headers = readFileSync(headersPath, 'utf8');
  for (const header of [
    'Content-Security-Policy',
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'Cross-Origin-Opener-Policy',
    'Cross-Origin-Resource-Policy',
  ]) {
    if (!headers.includes(header)) {
      addError(errors, `Static asset headers are missing ${header}`);
    }
  }

  // /lab/embed/* re-declares the site CSP so it can be framed. Fail if that copy drifts from /*.
  const policies = headers.match(/^\s*Content-Security-Policy:.*$/gm) ?? [];
  const normalized = new Set(
    policies.map((line) => line.trim().replace(/frame-ancestors [^;]*/, 'frame-ancestors')),
  );
  if (normalized.size > 1) {
    addError(
      errors,
      'Static asset headers declare Content-Security-Policy values that differ beyond frame-ancestors',
    );
  }
  if (policies.filter((line) => line.includes('frame-ancestors *')).length > 1) {
    addError(errors, 'Static asset headers relax frame-ancestors for more than one route');
  }

  if (!headers.includes('/_astro/*') || !headers.includes('immutable')) {
    addError(errors, 'Static asset headers are missing immutable /_astro/* caching');
  }
  for (const path of [
    '/rss.xml',
    '/sitemap.xml',
    '/sitemap-index.xml',
    '/robots.txt',
    '/.well-known/security.txt',
    '/search/*',
    '/pagefind/*',
    '/og/*',
    '/resume.pdf',
  ]) {
    if (!headers.includes(path)) {
      addError(errors, `Static asset headers are missing the ${path} policy`);
    }
  }
}

export function verifyRelease(root = process.cwd()) {
  const errors = [];
  const distDir = resolve(root, 'dist');
  const clientDir = join(distDir, 'client');
  const serverDir = join(distDir, 'server');
  const configPath = join(serverDir, 'wrangler.json');
  const entryPath = join(serverDir, 'entry.mjs');

  if (!isDirectory(clientDir)) addError(errors, 'Static client output is missing: dist/client');
  if (!isDirectory(serverDir)) addError(errors, 'Worker output is missing: dist/server');
  if (!existsSync(configPath))
    addError(errors, 'Generated Wrangler config is missing: dist/server/wrangler.json');
  if (!existsSync(entryPath))
    addError(errors, 'Worker entrypoint is missing: dist/server/entry.mjs');

  if (existsSync(configPath)) {
    try {
      const config = JSON.parse(readFileSync(configPath, 'utf8'));
      const generatedMain =
        typeof config.main === 'string' ? resolve(dirname(configPath), config.main) : null;
      const generatedAssets =
        config.assets && typeof config.assets.directory === 'string'
          ? resolve(dirname(configPath), config.assets.directory)
          : null;

      if (generatedMain !== entryPath) {
        addError(
          errors,
          `Generated Worker main must resolve to dist/server/entry.mjs (got ${generatedMain ?? 'missing'})`,
        );
      }
      if (generatedAssets !== clientDir) {
        addError(
          errors,
          `Generated assets directory must resolve to dist/client (got ${generatedAssets ?? 'missing'})`,
        );
      }
      if (config.assets?.binding !== 'ASSETS') {
        addError(errors, 'Generated assets binding must be ASSETS');
      }
    } catch (error) {
      addError(errors, `Generated Wrangler config is not valid JSON: ${error.message}`);
    }
  }

  for (const file of REQUIRED_CLIENT_FILES) {
    if (!existsSync(join(clientDir, file))) {
      addError(errors, `Required client artifact is missing: dist/client/${file}`);
    }
  }

  const securityPath = join(clientDir, '.well-known/security.txt');
  if (existsSync(securityPath)) {
    const expires = readFileSync(securityPath, 'utf8').match(/^Expires:\s*(\S+)/m)?.[1];
    if (!expires || !Number.isFinite(Date.parse(expires)) || Date.parse(expires) <= Date.now()) {
      addError(errors, 'Missing, invalid or expired security.txt Expires field');
    }
  }

  for (const retiredPath of ['newsletter/index.html', 'og/newsletter.png']) {
    if (existsSync(join(clientDir, retiredPath))) {
      addError(errors, `Retired newsletter artifact is still shipped: dist/client/${retiredPath}`);
    }
  }

  const sitemapPath = join(clientDir, 'sitemap.xml');
  if (existsSync(sitemapPath) && /\/newsletter(?:\/|<)/.test(readFileSync(sitemapPath, 'utf8'))) {
    addError(errors, 'Retired newsletter route is still present in sitemap.xml');
  }

  const llmsPath = join(clientDir, 'llms.txt');
  if (existsSync(llmsPath)) {
    const llms = readFileSync(llmsPath, 'utf8');
    if (!/^# \S/.test(llms)) addError(errors, 'llms.txt must start with an H1 site name');
    const targets = [...llms.matchAll(/\]\(([^)\s]*)\)/g)].map((match) => match[1]);
    if (targets.some((target) => !/^https:\/\/piyushmehta\.com\/(?!\/)/.test(target))) {
      addError(errors, 'llms.txt contains a non-production or malformed URL');
    }
  }

  const resumePath = join(clientDir, 'resume.pdf');
  if (existsSync(resumePath)) {
    const resume = readFileSync(resumePath);
    if (resume.subarray(0, 5).toString() !== '%PDF-') {
      addError(errors, 'Resume artifact is not a PDF: dist/client/resume.pdf');
    }
    if (/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(resume.toString('latin1'))) {
      addError(errors, 'Resume PDF contains a non-production link annotation');
    }
  }

  for (const path of SERVER_ONLY_CLIENT_PATHS) {
    if (existsSync(join(clientDir, path))) {
      addError(errors, `Server-only output leaked into dist/client: ${path}`);
    }
  }

  // Client source maps contain original sources and are publicly cacheable, so
  // they must only exist transiently while Sentry uploads them.
  if (isDirectory(clientDir)) {
    for (const entry of readdirSync(clientDir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
      const file = join(entry.parentPath, entry.name);
      if (/\bhref="\/(?!\/)[^"?#]+\/(?:[?#][^"]*)?"/.test(readFileSync(file, 'utf8'))) {
        addError(errors, `Internal link has a trailing slash: ${relative(clientDir, file)}`);
      }
    }
    const sourceMaps = collectSourceMaps(clientDir);
    if (sourceMaps.length > 0) {
      addError(
        errors,
        `Client output contains ${sourceMaps.length} source map(s): ${sourceMaps
          .slice(0, 3)
          .join(', ')}${sourceMaps.length > 3 ? ', …' : ''}`,
      );
    }
  }

  const relativeClient = relative(clientDir, serverDir);
  if (!relativeClient.startsWith('..')) {
    addError(errors, 'Worker output directory is not outside the public client directory');
  }

  verifyHeaders(clientDir, errors);

  if (isDirectory(serverDir)) {
    const bytes = gzippedServerBytes(serverDir);
    if (bytes > MAX_SERVER_GZIP_BYTES)
      addError(
        errors,
        `Gzipped Worker bundle is ${(bytes / 1024 / 1024).toFixed(2)}MB, over the ${(MAX_SERVER_GZIP_BYTES / 1024 / 1024).toFixed(1)}MB ceiling`,
      );
  }

  const redirectsPath = join(clientDir, '_redirects');
  if (existsSync(redirectsPath)) {
    const redirects = readFileSync(redirectsPath, 'utf8');
    let dynamic = false;
    let staticRules = 0;
    let dynamicRules = 0;
    for (const line of redirects.split('\n')) {
      const from = line.trim().split(/\s+/)[0];
      if (!from || from.startsWith('#')) continue;
      // Like Cloudflare, all rules after the first wildcard/placeholder count as dynamic.
      dynamic ||= /\*|:[A-Za-z]\w*/.test(from);
      if (dynamic) dynamicRules++;
      else staticRules++;
    }
    if (staticRules > 2000) {
      addError(
        errors,
        `_redirects exceeds Cloudflare's limit of 2000 static rules (${staticRules})`,
      );
    }
    if (dynamicRules > 100) {
      addError(
        errors,
        `_redirects exceeds Cloudflare's limit of 100 dynamic rules (${dynamicRules}); move exact rules before wildcards/placeholders`,
      );
    }
    if (!/^\/security\.txt\s+\/\.well-known\/security\.txt\s+301\s*$/m.test(redirects)) {
      addError(errors, 'Missing canonical security.txt redirect');
    }
    for (const retiredPath of ['/newsletter', '/newsletter/', '/og/newsletter.png']) {
      if (!redirects.includes(retiredPath)) {
        addError(errors, `Retired newsletter URL is missing a redirect: ${retiredPath}`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function main() {
  const result = verifyRelease(process.cwd());
  if (result.ok) {
    console.log('✅ Release artifacts verified');
    return;
  }

  for (const error of result.errors) console.error(`❌ ${error}`);
  process.exitCode = 1;
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) main();
