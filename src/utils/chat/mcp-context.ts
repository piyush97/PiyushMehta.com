/**
 * Live MCP grounding for Ask Piyush.
 *
 * When the "Attach my MCP" checkbox is on, the chat answers from the same
 * source of truth as https://piyushmehta.com/mcp: live GitHub REST + RSS via
 * src/utils/mcp/sources.ts, plus the curated DECISIONS in src/utils/mcp/data.ts.
 * This is an in-process call — no HTTP round-trip to /mcp, so no self-fetch
 * loop. The public endpoint stays the machine face; this is the same data.
 */
import { DECISIONS, PROFILE } from '@/utils/mcp/data';
import { fetchPosts, fetchProfile, fetchRepos, type Env } from '@/utils/mcp/sources';
import { isAllowedUrl } from './guard';
import { Bm25 } from './retrieve';

export type McpSelection = 'profile' | 'repos' | 'posts' | 'decisions';

export interface McpContext {
  /** Grounding block appended to the user turn, labelled as MCP data. */
  block: string;
  /** URLs the answer may cite. */
  sources: string[];
  selection: McpSelection;
}

/** Pick the MCP tool family by question intent, cheaply — no model call. */
export function selectMcpContext(question: string): McpSelection {
  const q = question.toLowerCase();
  if (/\b(decisions?|decided?|trade-?offs?|why did|chose|choose|choices?|rationale)\b/.test(q))
    return 'decisions';
  if (/\b(posts?|blogs?|write|writing|written|wrote|articles?|notes?|essays?|published)\b/.test(q))
    return 'posts';
  if (/\b(repos?|projects?|github|stars?|homelab|build|built|shipped|tools?|apps?)\b/.test(q))
    return 'repos';
  return 'profile';
}

const MAX_BLOCK_CHARS = 8_000;

function truncate(s: string): string {
  return s.length <= MAX_BLOCK_CHARS ? s : `${s.slice(0, MAX_BLOCK_CHARS)}\n…(truncated)`;
}

/**
 * Repo and feed text is untrusted. Without angle brackets it cannot close the block, and without
 * off-allowlist URLs a quoted description cannot trip the output guard and lose the answer.
 */
function esc(s: string): string {
  return s
    .replace(/[<>]/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\(\s*([^\s)]+)[^)]*\)/g, (match, label: string, dest: string) =>
      isAllowedUrl(dest) ? match : label,
    )
    .replace(/https?:\/\/[^\s)\]"']+/gi, (url) => (isAllowedUrl(url) ? url : ''));
}

/** The answer waits for this block, so a stalled source must not hold it up. */
const SOURCE_TIMEOUT_MS = 2_500;

async function withDeadline<T>(load: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new DOMException('Source timed out', 'TimeoutError');
      controller.abort(err);
      reject(err);
    }, ms);
  });
  try {
    return await Promise.race([load(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

const DECISION_INTENT =
  /\b(decisions?|decided?|trade-?offs?|why did|chose|choose|choices?|rationale)\b/gi;

const decisionIndex = new Bm25(
  DECISIONS.map((d) => ({
    id: d.id,
    title: d.title,
    url: d.evidence,
    text: `${d.id} ${d.id.replaceAll('-', ' ')} ${d.context} ${d.decision} ${d.tradeoff}`,
  })),
);
const decisionById = new Map(DECISIONS.map((d) => [d.id, d]));

export async function buildMcpContext(
  question: string,
  env: Env,
  onEvent?: (event: string, detail?: Record<string, unknown>) => void,
  timeoutMs = SOURCE_TIMEOUT_MS,
): Promise<McpContext | null> {
  const selection = selectMcpContext(question);
  try {
    let body = '';
    const sources: string[] = [];
    if (selection === 'profile') {
      const live = await withDeadline((signal) => fetchProfile(env, signal), timeoutMs).catch(
        () => null,
      );
      body = [
        `Curated profile (from profile-mcp): ${PROFILE.name}, ${PROFILE.role}, ${PROFILE.location}.`,
        `Current: ${PROFILE.current}. Previous: ${PROFILE.previous.join(', ')}.`,
        `Stack: ${PROFILE.stack.join(', ')}. Open to: ${PROFILE.openTo}.`,
        `Site: ${PROFILE.site} · Resume: ${PROFILE.resume} · LinkedIn: ${PROFILE.linkedin} · Contact: ${PROFILE.site}/contact-me`,
      ].join('\n');
      if (live && typeof live === 'object') {
        const l = live as Record<string, unknown>;
        if (typeof l.followers === 'number') body += `\nGitHub followers: ${l.followers}.`;
        if (typeof l.public_repos === 'number') body += `\nPublic repos: ${l.public_repos}.`;
      }
      sources.push(PROFILE.site, PROFILE.resume, 'https://github.com/piyush97');
    } else if (selection === 'repos') {
      const repos = (await withDeadline((signal) => fetchRepos(env, signal), timeoutMs))
        .filter((r) => !r.archived)
        .slice(0, 8);
      body = repos
        .map(
          (r) =>
            `- ${r.name} (${r.htmlUrl}) — ${r.description ?? 'No description.'} Stars: ${r.stars}. Language: ${r.language ?? 'unknown'}. Pushed: ${r.pushedAt}.`,
        )
        .join('\n');
      sources.push(...repos.map((r) => r.htmlUrl));
      if (!body) return null;
    } else if (selection === 'posts') {
      const posts = (await withDeadline((signal) => fetchPosts(env, signal), timeoutMs)).slice(
        0,
        5,
      );
      body = posts
        .map(
          (p) =>
            `- ${p.title} (${p.url})${p.publishedAt ? ` — published ${p.publishedAt}` : ''}. ${p.excerpt}`,
        )
        .join('\n');
      sources.push(...posts.map((p) => p.url));
      if (!body) return null;
    } else {
      // The best matches for the question; all of them when it names none.
      const ids = decisionIndex
        .search(question.replace(DECISION_INTENT, ' '), 3)
        .map((h) => h.chunk.id);
      const use = ids.length
        ? ids
            .map((id) => decisionById.get(id))
            .filter((d): d is (typeof DECISIONS)[number] => Boolean(d))
        : DECISIONS;
      body = use
        .map(
          (d) =>
            `- ${d.title} (evidence: ${d.evidence})\n  Context: ${d.context}\n  Decision: ${d.decision}\n  Tradeoff: ${d.tradeoff}`,
        )
        .join('\n');
      sources.push(...use.map((d) => d.evidence));
    }
    const block = `<mcp_context source="profile-mcp (https://piyushmehta.com/mcp)" selection="${selection}">\n${truncate(esc(body))}\n</mcp_context>`;
    onEvent?.('mcp_context', { selection, sources: sources.length });
    return { block, sources, selection };
  } catch (err) {
    onEvent?.('mcp_context_error', { selection, error: (err as Error)?.name });
    return null;
  }
}
