import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { renderPostMarkdown, stripMdxForMarkdown } from '../src/utils/post-markdown';

describe('stripMdxForMarkdown', () => {
  it('removes MDX imports and imported JSX components while preserving prose and code blocks', () => {
    const mdx = `import StepLedger from '../../../components/blog/StepLedger.tsx';
import {
  ComparisonRecord,
  RecordStack,
} from '../../../components/ComparisonRecord.astro';

Intro paragraph with \`<VirtualHost>\` and \`<IfModule http2_module>\` and{' '}spacing.

<StepLedger />

<ComparisonRecord
  columns={[{ label: 'A' }, { label: 'B' }]}
  rows={[]}
/>

\`\`\`ts
import { something } from './local';
const tag = <StepLedger />;
\`\`\`

## Next Section

Final paragraph.`;

    const out = stripMdxForMarkdown(mdx);
    assert.ok(!out.includes('StepLedger.tsx'));
    assert.ok(!out.includes('<ComparisonRecord'));
    assert.ok(
      out.includes('Intro paragraph with `<VirtualHost>` and `<IfModule http2_module>` and spacing.'),
    );
    assert.ok(out.includes("import { something } from './local';"));
    assert.ok(out.includes('const tag = <StepLedger />;'));
    assert.ok(out.includes('## Next Section\n\nFinal paragraph.'));
  });
});

describe('renderPostMarkdown', () => {
  it('renders a self-contained markdown document with canonical metadata', () => {
    const md = renderPostMarkdown({
      slug: 'example-post',
      title: 'Example Post',
      description: 'Short summary.',
      date: new Date('2026-12-01T12:00:00Z'),
      tags: ['AI Agents', 'Performance'],
      body: '## Heading\n\nBody text.',
      canonicalUrl: 'https://piyushmehta.com/blog/example-post',
    });

    assert.ok(md.startsWith('# Example Post\n\n> Short summary.\n\n'));
    assert.ok(md.includes('- Canonical: https://piyushmehta.com/blog/example-post'));
    assert.ok(md.includes('- Published: 2026-12-01'));
    assert.ok(md.includes('- Tags: AI Agents, Performance'));
    assert.ok(md.endsWith('## Heading\n\nBody text.\n'));
  });
});
