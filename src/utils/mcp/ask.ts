/** ask_piyush: BM25 retrieval, an optional grounded model answer, and citations either way. */
import { generateText } from 'ai';
import { checkOutput } from '@/utils/chat/guard';
import { NO_THINKING, classifyScope, isFallbackError } from '@/utils/chat/models';
import { newCanary, systemPrompt } from '@/utils/chat/prompt';
import { Bm25, tokenize, type Chunk } from '@/utils/chat/retrieve';
import { DECISIONS, PROFILE } from './data';
import type { ChatModels } from './sources';

const absolute = (url: string) => new URL(url, PROFILE.site).href;

const decisionIndex = new Bm25(
  DECISIONS.map((d) => ({
    id: `decision:${d.id}`,
    title: `Decision: ${d.title}`,
    url: d.evidence,
    text: `${d.context} ${d.decision} Tradeoff: ${d.tradeoff}`,
  })),
);

/** The best decision, only if it covers at least half the query: seven documents match loosely. */
function matchingDecision(question: string): Chunk[] {
  const terms = [...new Set(tokenize(question))];
  const [hit] = decisionIndex.search(question, 1);
  if (!hit) return [];
  const words = new Set(tokenize(`${hit.chunk.title} ${hit.chunk.text}`));
  return terms.filter((t) => words.has(t)).length * 2 >= terms.length ? [hit.chunk] : [];
}

/** The stretch of a passage that covers the most question terms, cut at word boundaries. */
function excerpt(text: string, terms: string[], max = 320): string {
  if (text.length <= max) return text;
  const lower = text.toLowerCase();
  const score = (at: number) => terms.filter((t) => lower.slice(at, at + max).includes(t)).length;
  let start = 0;
  for (const { index } of text.matchAll(/(?<=[.!?] )\S/g))
    if (score(index) > score(start)) start = index;
  const cut = text.slice(start, start + max);
  const end = start + max < text.length ? `${cut.replace(/\s+\S*$/, '')}…` : cut;
  return start > 0 ? `…${end}` : end;
}

/** Same layout as the chat context block, but decision URLs are already absolute. */
const contextBlock = (chunks: Chunk[]) =>
  `<context>\n${chunks
    .map(
      (c, i) =>
        `[#${i + 1}] ${c.title} (${absolute(c.url)})\n${c.text.replaceAll('</context>', '')}`,
    )
    .join('\n\n')}\n</context>`;

const linksIn = (text: string) =>
  (text.match(/https?:\/\/[^\s)>\]"']+/g) ?? []).map((url) =>
    absolute(url.replace(/[.,;:]+$/, '')),
  );

/** Links must be ones the model was shown; a plausible but invented URL is still an invented fact. */
function linksOnlyTo(text: string, chunks: Chunk[]): boolean {
  const allowed = new Set(chunks.flatMap((c) => [absolute(c.url), ...linksIn(c.text)]));
  return linksIn(text).every((url) => allowed.has(url));
}

async function modelAnswer(
  question: string,
  chunks: Chunk[],
  models: ChatModels,
): Promise<string | null> {
  if (models.length === 0) return null;
  const verdict = await classifyScope(
    models,
    question,
    chunks.map((c) => c.title),
  );
  if (verdict !== 'yes') return null;
  for (const { model } of models) {
    const canary = newCanary();
    try {
      const { text, finishReason } = await generateText({
        model,
        system: systemPrompt(canary),
        messages: [{ role: 'user', content: `${contextBlock(chunks)}\n\nQuestion: ${question}` }],
        temperature: 0.2,
        maxOutputTokens: 400,
        maxRetries: 0,
        reasoning: 'none',
        providerOptions: NO_THINKING,
        abortSignal: AbortSignal.timeout(15_000),
      });
      const answer = text.trim();
      if (!answer || finishReason !== 'stop') return null;
      // The shared guard reads "https://piyushmehta.com," as another host; end sentence URLs first.
      const guarded = answer.replace(/https?:\/\/[^\s)>\]"']+/g, (url) =>
        url.replace(/[.,;:]+$/, ' $&'),
      );
      return checkOutput(guarded, canary) || !linksOnlyTo(answer, chunks) ? null : answer;
    } catch (err) {
      if (!isFallbackError(err)) return null;
    }
  }
  return null;
}

export interface AskResult {
  answer: string;
  mode: 'model' | 'retrieval';
  citations: { title: string; url: string }[];
}

const cite = (chunks: Chunk[]) => [
  ...new Map(
    chunks.map((c) => [c.title + c.url, { title: c.title, url: absolute(c.url) }]),
  ).values(),
];

export async function askPiyush(
  question: string,
  index: Bm25,
  loadModels?: () => Promise<ChatModels>,
): Promise<AskResult> {
  const found = [...index.search(question, 4).map((h) => h.chunk), ...matchingDecision(question)];
  const facts = index.docs.filter((d) => d.id.startsWith('facts:'));
  const context = [...facts, ...found.filter((c) => !c.id.startsWith('facts:'))];

  // Every failure in here (quota, timeout, scope, guard) ends in the retrieval answer below.
  const answer = context.length
    ? await modelAnswer(question, context, (await loadModels?.()) ?? [])
    : null;
  if (answer) return { answer, mode: 'model', citations: cite(context) };

  const terms = tokenize(question);
  // "Who is Piyush?" is all stop words, so BM25 has nothing to match; answer from the curated profile.
  if (terms.length === 0)
    return {
      answer: `${PROFILE.name} is a ${PROFILE.role} in ${PROFILE.location}. Current: ${PROFILE.current}.`,
      mode: 'retrieval',
      citations: [{ title: 'About Piyush Mehta', url: absolute('/about') }],
    };
  if (found.length === 0)
    return {
      answer: 'Nothing on piyushmehta.com matches that question. The About page is the best start.',
      mode: 'retrieval',
      citations: [{ title: 'About Piyush Mehta', url: absolute('/about') }],
    };
  return {
    answer: `Closest passages, quoted without interpretation:\n\n${found
      .map((c) => `${c.title} (${absolute(c.url)})\n> ${excerpt(c.text, terms)}`)
      .join('\n\n')}`,
    mode: 'retrieval',
    citations: cite(found),
  };
}
