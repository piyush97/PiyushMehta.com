import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { YAML } from 'bun';
import { blogTopics, getPostTopics } from '../src/utils/blog-topics';

describe('blog topics', () => {
  it('offers eight topics', () => {
    assert.equal(blogTopics.length, 8);
  });

  it('matches tags whatever their case and returns every topic that applies', () => {
    assert.deepEqual(getPostTopics(['Architecture', 'SECURITY']), ['Security', 'System Design']);
    assert.deepEqual(getPostTopics(['unmapped']), []);
  });

  it('places every published post in at least one topic', () => {
    const root = new URL('../src/content/blog/', import.meta.url);
    const unplaced: string[] = [];
    let checked = 0;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const source = readFileSync(new URL(`${entry.name}/index.mdx`, root), 'utf8');
      const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? '';
      const data = YAML.parse(frontmatter) as { draft?: boolean; tags?: string[] };
      if (data.draft) continue;
      checked += 1;
      if (getPostTopics(data.tags ?? []).length === 0) unplaced.push(entry.name);
    }
    assert.ok(checked > 0);
    assert.deepEqual(unplaced, [], 'add one of their tags to src/utils/blog-topics.ts');
  });
});
