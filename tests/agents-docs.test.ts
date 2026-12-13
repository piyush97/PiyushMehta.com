import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Agent guides go stale silently. Every concrete repo path they cite must exist.
const GUIDES = ['AGENTS.md', 'src/components/AGENTS.md', 'src/pages/AGENTS.md'];
const ROOTS = /^(?:src|scripts|tests|public|docs|evals|\.github)\//;

function citedPaths(markdown: string): string[] {
  const paths = new Set<string>();
  for (const [, code] of markdown.matchAll(/`([^`\s]+)`/g)) {
    const path = code.replace(/[),.:;]+$/, '').replace(/\/$/, '');
    // Skip placeholders, globs and route patterns such as <slug>, **, {a,b} and [slug].
    if (!ROOTS.test(path) || /[<>*{}]/.test(path) || path.includes('...')) continue;
    paths.add(path);
  }
  return [...paths];
}

describe('agent guides', () => {
  for (const guide of GUIDES) {
    it(`${guide} cites only existing paths`, () => {
      const generatedOrIgnored = ['public/resume.pdf', 'public/_chat'];
      const missing = citedPaths(readFileSync(join(process.cwd(), guide), 'utf8')).filter(
        (path) =>
          !generatedOrIgnored.includes(path) &&
          !path.startsWith('src/data/') &&
          !existsSync(join(process.cwd(), path)),
      );
      assert.deepEqual(missing, [], `${guide} references missing paths`);
    });
  }
});
