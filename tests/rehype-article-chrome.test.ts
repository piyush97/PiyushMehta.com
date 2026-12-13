import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rehypeHeadingIds } from '@astrojs/markdown-remark';
import { visit } from 'unist-util-visit';
import { rehypeArticleChrome } from '../src/utils/rehype-article-chrome.mjs';

describe('rehypeArticleChrome', () => {
  it('wraps pre.astro-code in .code-block with language bar and copy button', () => {
    const tree = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'pre',
          properties: { className: ['astro-code'], dataLanguage: 'ts' },
          children: [
            {
              type: 'element',
              tagName: 'code',
              properties: {},
              children: [{ type: 'text', value: 'const x = 1;' }],
            },
          ],
        },
      ],
    };

    const transform = rehypeArticleChrome();
    transform(tree);
    // Idempotent on second pass
    transform(tree);

    assert.equal(tree.children.length, 1);
    const wrapper = tree.children[0];
    assert.equal(wrapper.tagName, 'div');
    assert.deepEqual(wrapper.properties.className, ['code-block']);
    assert.equal(wrapper.children.length, 2);

    const bar = wrapper.children[0];
    assert.deepEqual(bar.properties.className, ['code-block__bar']);
    assert.equal(bar.properties.dataPagefindIgnore, '');
    assert.equal(bar.children[0].children[0].value, 'TypeScript');
    assert.deepEqual(bar.children[1].properties.className, ['code-block__copy']);
    assert.equal(bar.children[1].properties.ariaLabel, 'Copy TypeScript code');
    assert.equal(wrapper.children[1].tagName, 'pre');
  });

  it('appends SVG-only heading anchors and preserves heading ids/text through rehypeHeadingIds', () => {
    const tree = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'h2',
          properties: {},
          children: [{ type: 'text', value: 'When RAG is worth adding' }],
        },
        {
          type: 'element',
          tagName: 'h3',
          properties: {},
          children: [{ type: 'text', value: 'Latency budget' }],
        },
      ],
    };
    const file = { history: ['/tmp/post/index.mdx'], data: {} };

    rehypeHeadingIds()(tree, file);
    rehypeArticleChrome()(tree);
    // Simulate Astro running rehypeHeadingIds again after user rehypePlugins
    const secondFile = { history: ['/tmp/post/index.mdx'], data: {} };
    rehypeHeadingIds()(tree, secondFile);

    assert.deepEqual(secondFile.data.astro.headings, [
      { depth: 2, slug: 'when-rag-is-worth-adding', text: 'When RAG is worth adding' },
      { depth: 3, slug: 'latency-budget', text: 'Latency budget' },
    ]);

    const anchors = [];
    visit(tree, 'element', (node) => {
      if (node.tagName === 'a' && node.properties?.className?.includes('heading-anchor')) {
        anchors.push(node);
      }
    });
    assert.equal(anchors.length, 2);
    assert.equal(anchors[0].properties.href, '#when-rag-is-worth-adding');
    assert.equal(anchors[0].properties.ariaLabel, 'Copy link to When RAG is worth adding');
    // Zero text nodes inside the anchor
    let textNodes = 0;
    visit(anchors[0], 'text', () => {
      textNodes += 1;
    });
    assert.equal(textNodes, 0);
  });
});
