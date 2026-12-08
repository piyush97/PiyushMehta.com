/**
 * Readable fallback for cards mode. When a Lang program cannot be rendered as cards (a small model
 * emitted an unknown component, the stream was cut off, or the output guard appended a refusal),
 * the visitor gets the program's strings as Markdown instead of raw `root = Answer(...)` code.
 * Pure and dependency-free so the client can use it without loading the OpenUI runtime.
 */

/** A Lang statement: `name = Component(` or `name = [`; the rest may be cut off or span lines. */
const STATEMENT = /^\s*[A-Za-z_]\w*\s*=\s*([A-Za-z_]\w*\s*\(|\[)/;
/**
 * Any line of a program, including continuation lines of a multi-line statement: a call, a string,
 * a bracket, or a reference followed by `,` `]` or `)`. Prose such as an appended refusal is not.
 */
const PROGRAM_LINE = /^\s*(?:[A-Za-z_]\w*\s*=|[A-Za-z_]\w*\s*\(|[A-Za-z_]\w*\s*[,\])]|["[\]),])/;
/** A component call or a string literal; a string may be unterminated at the end of a cut-off line. */
const TOKEN = /([A-Za-z_]\w*)\s*\(|"((?:[^"\\\n]|\\.)*)("|$)/gm;
const FENCE = /^\s*```/;

type Call = { name: string; strings: string[] };

function decode(raw: string, terminated: boolean): string {
  if (terminated) {
    try {
      return JSON.parse(`"${raw}"`) as string;
    } catch {
      // Not JSON-compatible escaping; fall through to the literal text.
    }
  }
  return raw.replace(/\\(.)/g, '$1');
}

function format({ name, strings: [first, second, ...rest] }: Call): string | null {
  if (first === undefined) return null;
  switch (name) {
    case 'Answer':
      return `**${first}**`;
    case 'Fact':
      return second === undefined ? `- ${first}` : `- **${first}:** ${second}`;
    case 'Link':
      return second === undefined ? `- ${first}` : `- [${first}](${second})`;
    default:
      return `- ${[first, second, ...rest].filter((s) => s !== undefined).join(' — ')}`;
  }
}

/**
 * Converts a (possibly invalid or truncated) OpenUI Lang answer into Markdown for `Answer`.
 * Text with no Lang statement at all (the model answered in Markdown) is returned unchanged;
 * non-program lines such as an appended refusal are kept as paragraphs.
 */
export function langToMarkdown(text: string): string {
  const lines = text.split('\n');
  if (!lines.some((l) => STATEMENT.test(l))) return text;
  // Program calls and prose lines in order; a call's strings may continue on later lines.
  const items: (Call | string)[] = [];
  let current: Call | undefined;
  for (const line of lines) {
    if (FENCE.test(line) || !line.trim()) continue;
    if (!PROGRAM_LINE.test(line)) {
      items.push(line.trim());
      current = undefined;
      continue;
    }
    for (const m of line.matchAll(TOKEN)) {
      if (m[1] !== undefined) {
        current = { name: m[1], strings: [] };
        items.push(current);
      } else if (current) {
        const s = decode(m[2], m[3] === '"').trim();
        if (s) current.strings.push(s);
      }
    }
  }
  const out: string[] = [];
  let lastWasItem = false;
  for (const item of items) {
    const line = typeof item === 'string' ? item : format(item);
    if (!line) continue;
    const isItem = line.startsWith('- ');
    // A blank line between blocks, none between consecutive list items.
    if (out.length > 0 && !(isItem && lastWasItem)) out.push('');
    out.push(line);
    lastWasItem = isItem;
  }
  return out.join('\n');
}
