/**
 * Renders a published MDX post into clean, self-contained Markdown for static `/blog/<slug>.md`
 * endpoints so AI agents can read articles directly from edge static assets without SSR work.
 */
export interface PostMarkdownInput {
  slug: string;
  title: string;
  description?: string;
  date: Date;
  updatedDate?: Date;
  author?: string;
  tags?: string[];
  body: string;
  canonicalUrl: string;
}

const FENCE_RE = /^(\s{0,3})(`{3,}|~{3,})/;
const IMPORT_EXPORT_RE = /^(?:import|export)\s/;
const IMPORT_BINDINGS_RE = /^import\s+([\s\S]*?)\s+from\s+['"][^'"]+['"];?\s*$/;

function collectImportedComponents(lines: string[]): Set<string> {
  const names = new Set<string>();
  let fence: string | null = null;
  let statement = '';

  for (const line of lines) {
    const fenceMatch = line.match(FENCE_RE);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[2];
      else if (line.trim().startsWith(fence) && /^\s{0,3}(`{3,}|~{3,})\s*$/.test(line)) {
        fence = null;
      }
      continue;
    }
    if (fence) continue;

    if (!statement && !line.startsWith('import ')) continue;
    statement = statement ? `${statement} ${line.trim()}` : line.trim();
    if (!statement.includes(' from ')) continue;

    const match = statement.match(IMPORT_BINDINGS_RE);
    if (match) {
      const clause = match[1].replace(/[{}]/g, ' ');
      for (const part of clause.split(',')) {
        const alias = part
          .trim()
          .split(/\s+as\s+/i)
          .at(-1)
          ?.trim();
        if (alias && /^[A-Z][A-Za-z0-9]*$/.test(alias)) names.add(alias);
      }
    }
    statement = '';
  }

  return names;
}

function cleanJsxSpacing(line: string): string {
  // Replace JSX whitespace escapes like {' '} only outside inline code spans.
  return line
    .split(/(`[^`]*`)/g)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(/\{['"] ['"]\}/g, ' ')))
    .join('');
}

function isTopLevelImportOrExport(line: string): boolean {
  return IMPORT_EXPORT_RE.test(line);
}

/** Strips MDX import/export statements and interactive island JSX blocks while preserving code fences. */
export function stripMdxForMarkdown(body: string): string {
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const importedComponents = collectImportedComponents(lines);
  const out: string[] = [];

  let fence: string | null = null;
  let inStatement = false;
  let jsxDepth = 0;
  let activeJsxTag = '';

  for (const line of lines) {
    const fenceMatch = line.match(FENCE_RE);
    if (fenceMatch) {
      if (!fence) {
        fence = fenceMatch[2];
        out.push(line);
      } else if (line.trim().startsWith(fence) && /^\s{0,3}(`{3,}|~{3,})\s*$/.test(line)) {
        fence = null;
        out.push(line);
      } else {
        out.push(line);
      }
      continue;
    }

    if (fence) {
      out.push(line);
      continue;
    }

    const trimmed = line.trim();

    if (inStatement) {
      if (trimmed.includes(';') || /\bfrom\s+['"][^'"]+['"]/.test(trimmed)) inStatement = false;
      continue;
    }

    if (isTopLevelImportOrExport(trimmed)) {
      if (
        !trimmed.includes(';') &&
        !/\bfrom\s+['"][^'"]+['"]/.test(trimmed) &&
        !trimmed.endsWith('}')
      ) {
        inStatement = true;
      }
      continue;
    }

    if (jsxDepth > 0) {
      if (trimmed.includes(`</${activeJsxTag}>`) || trimmed === '/>') {
        jsxDepth = 0;
        activeJsxTag = '';
      }
      continue;
    }

    const jsxStart = trimmed.match(/^<([A-Z][A-Za-z0-9]*)\b/);
    if (jsxStart && importedComponents.has(jsxStart[1])) {
      const tag = jsxStart[1];
      if (!trimmed.endsWith('/>') && !trimmed.includes(`</${tag}>`)) {
        jsxDepth = 1;
        activeJsxTag = tag;
      }
      continue;
    }

    out.push(cleanJsxSpacing(line));
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function renderPostMarkdown(input: PostMarkdownInput): string {
  const published = input.date.toISOString().slice(0, 10);
  const updated = input.updatedDate ? input.updatedDate.toISOString().slice(0, 10) : null;
  const metaLines = [
    `Canonical: ${input.canonicalUrl}`,
    `Author: ${input.author || 'Piyush Mehta'}`,
    `Published: ${published}`,
    ...(updated ? [`Updated: ${updated}`] : []),
    ...(input.tags?.length ? [`Tags: ${input.tags.join(', ')}`] : []),
  ];

  const sections = [
    `# ${input.title}`,
    input.description ? `> ${input.description}` : '',
    metaLines.map((line) => `- ${line}`).join('\n'),
    stripMdxForMarkdown(input.body),
  ].filter(Boolean);

  return `${sections.join('\n\n')}\n`;
}
