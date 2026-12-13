import { SKIP, visit } from 'unist-util-visit';

export const LANG_LABELS = {
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  javascript: 'JavaScript',
  jsx: 'JSX',
  sh: 'Shell',
  bash: 'Shell',
  shell: 'Shell',
  zsh: 'Shell',
  yml: 'YAML',
  yaml: 'YAML',
  json: 'JSON',
  css: 'CSS',
  html: 'HTML',
  sql: 'SQL',
  md: 'Markdown',
  mdx: 'MDX',
  go: 'Go',
  py: 'Python',
  python: 'Python',
  rs: 'Rust',
  rust: 'Rust',
  diff: 'Diff',
  plaintext: 'Code',
  text: 'Code',
};

function getClasses(properties) {
  if (!properties) return [];
  if (Array.isArray(properties.className)) return properties.className.map(String);
  if (typeof properties.className === 'string')
    return properties.className.split(/\s+/).filter(Boolean);
  if (typeof properties.class === 'string') return properties.class.split(/\s+/).filter(Boolean);
  return [];
}

function extractText(node) {
  if (!node) return '';
  if (node.type === 'text') return String(node.value ?? '');
  if (!Array.isArray(node.children)) return '';
  return node.children.map(extractText).join('');
}

function svgElement(paths, size = 14) {
  return {
    type: 'element',
    tagName: 'svg',
    properties: {
      ariaHidden: 'true',
      viewBox: '0 0 24 24',
      width: String(size),
      height: String(size),
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '2',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    },
    children: paths.map((d) => ({
      type: 'element',
      tagName: 'path',
      properties: { d },
      children: [],
    })),
  };
}

/**
 * Rehype plugin that wraps Shiki code blocks in `.code-block` with a language
 * bar + Copy button and appends SVG-only `.heading-anchor` links to `h2`/`h3`
 * elements at build time so article pages render with zero client-side CLS.
 */
export function rehypeArticleChrome() {
  return (tree) => {
    visit(tree, 'element', (node, index, parent) => {
      if (
        node.tagName === 'pre' &&
        getClasses(node.properties).includes('astro-code') &&
        parent &&
        typeof index === 'number' &&
        !getClasses(parent.properties).includes('code-block')
      ) {
        const rawLang = String(
          node.properties?.['data-language'] ?? node.properties?.dataLanguage ?? 'plaintext',
        ).toLowerCase();
        const langLabel = LANG_LABELS[rawLang] ?? rawLang;

        const wrapper = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['code-block'] },
          children: [
            {
              type: 'element',
              tagName: 'div',
              properties: { className: ['code-block__bar'], dataPagefindIgnore: '' },
              children: [
                {
                  type: 'element',
                  tagName: 'span',
                  properties: { className: ['code-block__lang'] },
                  children: [{ type: 'text', value: langLabel }],
                },
                {
                  type: 'element',
                  tagName: 'button',
                  properties: {
                    type: 'button',
                    className: ['code-block__copy'],
                    ariaLabel: `Copy ${langLabel} code`,
                  },
                  children: [
                    svgElement([
                      'M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2',
                      'M10 2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z',
                    ]),
                    {
                      type: 'element',
                      tagName: 'span',
                      properties: {},
                      children: [{ type: 'text', value: 'Copy' }],
                    },
                  ],
                },
                {
                  type: 'element',
                  tagName: 'span',
                  properties: {
                    className: ['sr-only'],
                    role: 'status',
                    ariaLive: 'polite',
                  },
                  children: [],
                },
              ],
            },
            node,
          ],
        };

        parent.children[index] = wrapper;
        return SKIP;
      }

      if (
        (node.tagName === 'h2' || node.tagName === 'h3') &&
        typeof node.properties?.id === 'string' &&
        node.properties.id.length > 0 &&
        Array.isArray(node.children)
      ) {
        const hasAnchor = node.children.some(
          (child) =>
            child.type === 'element' && getClasses(child.properties).includes('heading-anchor'),
        );
        if (hasAnchor) return;

        const id = node.properties.id;
        const headingTitle = extractText(node).trim();
        node.children.push({
          type: 'element',
          tagName: 'a',
          properties: {
            className: ['heading-anchor'],
            href: `#${id}`,
            ariaLabel: `Copy link to ${headingTitle}`,
          },
          children: [
            svgElement(
              [
                'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71',
                'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
              ],
              16,
            ),
          ],
        });
      }
    });
  };
}
