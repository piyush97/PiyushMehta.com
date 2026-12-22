#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EMBED_HTTP_CSP_POLICY, HTTP_CSP_POLICY } from '../src/utils/csp-policy.mjs';

const headersPath = resolve(process.cwd(), 'public/_headers');
const content = readFileSync(headersPath, 'utf8');

const lines = content.split('\n');
let section = '';
const updated = lines.map((line) => {
  if (line && !line.startsWith('#') && !/^\s/.test(line)) {
    section = line.trim();
    return line;
  }
  if (line.trim().startsWith('Content-Security-Policy:')) {
    const policy = section === '/lab/embed/*' ? EMBED_HTTP_CSP_POLICY : HTTP_CSP_POLICY;
    return `  Content-Security-Policy: ${policy}`;
  }
  return line;
});

const next = updated.join('\n');
if (next !== content) {
  writeFileSync(headersPath, next);
  console.log('Synced CSP lines in public/_headers from src/utils/csp-policy.mjs');
}
