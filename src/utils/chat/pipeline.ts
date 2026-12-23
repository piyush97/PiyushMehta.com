/**
 * Chat pipeline: gate -> classify -> stream with output guard. Pure of Cloudflare
 * bindings so it can be unit-tested with fake models.
 */
import {
  createUIMessageStream,
  type UIMessage,
  createUIMessageStreamResponse,
  streamText,
} from 'ai';
import { collectContextUrls, createStreamGuard } from './guard';
import { NO_THINKING, chatModels, classifyScope, isFallbackError } from './models';
import { genuiSystemPrompt } from './openui';
import { langToMarkdown } from './openui-text';
import {
  POST_UNAVAILABLE,
  REFUSAL,
  UNAVAILABLE,
  buildMessages,
  classifierInput,
  newCanary,
  postAskSystemPrompt,
  postClassifierInput,
  postContextBlock,
  postRefusal,
  postSummarySystemPrompt,
  systemPrompt,
} from './prompt';
import {
  fallbackChunks,
  noteHeadings,
  noteProseText,
  noteSource,
  noteText,
  postUrl,
  type PostNote,
} from './post-context';
import { topicGate, type Bm25, type Chunk } from './retrieve';
import type { ChatMessage } from './schema';

export interface PipelineDeps {
  models: ReturnType<typeof chatModels>;
  index?: Bm25;
  providerTimeoutMs?: number;
  onEvent?: (event: string, detail?: Record<string, unknown>) => void;
}

/** What the pipeline actually did for one answer; rendered by the UI as the trace line. */
export interface ChatTrace {
  scope: 'meta' | 'classifier' | 'unavailable' | 'post';
  verdict: 'answered' | 'refused' | 'unavailable' | 'interrupted';
  sources: number;
  provider?: string;
  guard?: 'passed' | 'blocked';
  genui?: boolean;
}
/** Server signature over a completed answer and its question; lets a follow-up replay the pair. */
export interface ChatTurn {
  sig: string;
}
export type ChatUIMessage = UIMessage<unknown, { trace: ChatTrace; turn: ChatTurn }>;

// Enough headroom for dense multi-chunk answers (observed ~500 tokens on case studies) to finish
// cleanly with `finishReason: 'stop'`; shorter answers stop naturally earlier at no extra cost.
export const MAX_OUTPUT_TOKENS = 800;
// Lang programs carry component scaffolding around the same facts, so they need headroom.
const MAX_GENUI_OUTPUT_TOKENS = 800;
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

function textResponse(text: string, source: string, trace: ChatTrace) {
  const stream = createUIMessageStream<ChatUIMessage>({
    execute({ writer }) {
      writer.write({ type: 'data-trace', id: 'trace', data: trace });
      writer.write({ type: 'text-start', id: 't' });
      writer.write({ type: 'text-delta', id: 't', delta: text });
      writer.write({ type: 'text-end', id: 't' });
    },
  });
  return createUIMessageStreamResponse({
    stream,
    headers: { ...NO_STORE, 'X-Chat-Source': source },
  });
}

const dedupe = (chunks: Chunk[]) =>
  [...new Map(chunks.map((c) => [c.url, c])).values()].slice(0, 3);

/** Everything that differs between scopes; the streaming, fallback and guard loop is shared. */
interface AnswerPlan {
  scope: ChatTrace['scope'];
  system: (canary: string) => string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  sources: Chunk[];
  /** Additional grounded text whose HTTPS URLs may be cited verbatim. */
  allowedTexts?: string[];
  refusal: string;
  unavailable: string;
  genui?: boolean;
  maxOutputTokens?: number;
  /** Called with the guarded text of a completed, unblocked answer (summary memoization). */
  onAnswered?: (text: string) => Promise<void>;
  /** Signs the exact text of a completed, unblocked answer so a follow-up can cite it. */
  signAnswer?: (text: string) => Promise<string>;
}

function streamAnswer(
  plan: AnswerPlan,
  models: PipelineDeps['models'],
  deps: PipelineDeps,
  abortSignal?: AbortSignal,
): Response {
  const { onEvent } = deps;
  const { scope, sources: chunks } = plan;
  const canary = newCanary();
  const extraAllowedUrls = collectContextUrls(
    ...chunks.flatMap((c) => [c.text, `https://piyushmehta.com${c.url}`]),
    ...(plan.allowedTexts ?? []),
  );

  // Stream from the first provider that starts; fall through only on quota/capacity errors.
  const stream = createUIMessageStream<ChatUIMessage>({
    async execute({ writer }) {
      const sourceCount = dedupe(chunks).length;
      const trace = (extra: Partial<ChatTrace> = {}) =>
        writer.write({
          type: 'data-trace',
          id: 'trace',
          data: {
            scope,
            verdict: 'answered',
            sources: sourceCount,
            ...(plan.genui ? { genui: true } : {}),
            ...extra,
          },
        });
      trace();
      for (const [i, { name, model }] of models.entries()) {
        const guard = createStreamGuard(
          canary,
          '\n\n' + plan.refusal,
          (v) => onEvent?.('output_blocked', { violation: v, provider: name }),
          extraAllowedUrls,
        );
        let started = false;
        let shown = '';
        let finishReason: string | undefined;
        // AI SDK v7 reports an aborted stream (client stop or provider timeout) as an `abort`
        // part and closes cleanly; it does not throw.
        let aborted = false;
        const providerSignal = AbortSignal.any([
          ...(abortSignal ? [abortSignal] : []),
          AbortSignal.timeout(deps.providerTimeoutMs ?? 30_000),
        ]);
        try {
          const result = streamText({
            model,
            system: plan.system(canary),
            messages: plan.messages,
            temperature: 0.2,
            maxOutputTokens: plan.maxOutputTokens ?? MAX_OUTPUT_TOKENS,
            maxRetries: 0,
            // Reasoning models would spend the whole output budget thinking.
            reasoning: 'none',
            providerOptions: NO_THINKING,
            abortSignal: providerSignal,
            // Surface errors through fullStream; never print prompt content.
            onError: () => {},
          });
          const emit = (delta: string) => {
            if (!started) writer.write({ type: 'text-start', id: 't' });
            started = true;
            shown += delta;
            writer.write({ type: 'text-delta', id: 't', delta });
          };
          for await (const part of result.fullStream) {
            if (part.type === 'text-delta') {
              const out = guard.push(part.text);
              if (out) emit(out);
              if (guard.tripped) break;
            } else if (part.type === 'finish') {
              finishReason = part.finishReason;
            } else if (part.type === 'abort') {
              aborted = true;
            } else if (part.type === 'error') {
              throw part.error;
            }
          }
          const tail = guard.flush();
          if (tail) emit(tail);
          // An empty completion is a provider failure, not an answer.
          if (!started && !guard.tripped)
            throw Object.assign(new Error('empty completion'), { statusCode: 503 });
          writer.write({ type: 'text-end', id: 't' });
          // A blocked answer ends early by design. Anything else that did not finish with `stop`
          // (aborted, timed out, cut at the token limit) is a partial answer and must say so.
          const interrupted =
            !guard.tripped && (aborted || providerSignal.aborted || finishReason !== 'stop');
          if (interrupted) {
            trace({ verdict: 'interrupted', provider: name, guard: 'passed', sources: 0 });
            onEvent?.('interrupted', { provider: name, finishReason, aborted });
            return;
          }
          if (!guard.tripped)
            for (const s of dedupe(chunks))
              writer.write({
                type: 'source-url',
                sourceId: s.id,
                url: `https://piyushmehta.com${s.url}`,
                title: s.title,
              });
          trace({
            provider: name,
            guard: guard.tripped ? 'blocked' : 'passed',
            sources: guard.tripped ? 0 : sourceCount,
          });
          onEvent?.('answered', { provider: name, chunks: chunks.length });
          // Only a complete answer may be memoized: an aborted, timed-out, truncated or blank
          // stream would otherwise be replayed to every reader until the cache expires.
          if (!guard.tripped && finishReason === 'stop' && shown.trim()) {
            await plan.onAnswered?.(shown);
            if (plan.signAnswer)
              writer.write({
                type: 'data-turn',
                id: 'turn',
                data: { sig: await plan.signAnswer(shown) },
              });
          }
          return;
        } catch (err) {
          onEvent?.('provider_error', {
            provider: name,
            status: (err as { statusCode?: number })?.statusCode,
          });
          // Can only fall back if nothing has been shown yet.
          if (
            !started &&
            !abortSignal?.aborted &&
            i < models.length - 1 &&
            isFallbackError(providerSignal.aborted ? providerSignal.reason : err)
          )
            continue;
          trace({ verdict: started ? 'interrupted' : 'unavailable', provider: name });
          if (!started) writer.write({ type: 'text-start', id: 't' });
          writer.write({ type: 'text-delta', id: 't', delta: started ? '' : plan.unavailable });
          writer.write({ type: 'text-end', id: 't' });
          return;
        }
      }
    },
    onError: () => plan.unavailable,
  });
  return createUIMessageStreamResponse({ stream, headers: NO_STORE });
}

export interface RunChatOptions {
  /** Cards mode: answer as one OpenUI Lang program instead of Markdown (ADR-0005). */
  genui?: boolean;
  /** Live MCP grounding block (profile-mcp); appended after BM25 context. */
  mcpContext?: string;
  /** Lazy MCP loader; called only after the scope classifier approves the question. */
  loadMcpContext?: () => Promise<string | undefined>;
  /** Signs a completed answer (see `signTurn`); without it no follow-up context is offered. */
  signAnswer?: (answer: string) => Promise<string>;
}

export async function runChat(
  question: string,
  history: ChatMessage[],
  deps: PipelineDeps,
  abortSignal?: AbortSignal,
  { genui = false, signAnswer, mcpContext, loadMcpContext }: RunChatOptions = {},
): Promise<Response> {
  const { models, onEvent } = deps;
  // `history` holds only server-signed pairs. A Cards answer is a Lang program; give the model the
  // readable text so a Markdown follow-up is not nudged into Lang syntax.
  const turns = history.map((m) =>
    m.role === 'assistant' ? { ...m, text: langToMarkdown(m.text) } : m,
  );
  const previousQuestion = turns.findLast((m) => m.role === 'user')?.text;
  if (models.length === 0)
    return textResponse(UNAVAILABLE, 'unavailable', {
      scope: 'unavailable',
      verdict: 'unavailable',
      sources: 0,
    });

  // 1. Greetings pass; every other question needs an explicit YES from the classifier.
  const gate = topicGate(question, deps.index, previousQuestion);
  if (gate.kind === 'classify') {
    const titles = gate.chunks.map((c) => c.title);
    const verdict = await classifyScope(
      models,
      question,
      titles,
      previousQuestion ? classifierInput(question, titles, previousQuestion) : undefined,
    );
    if (verdict !== 'yes') {
      onEvent?.(verdict === 'no' ? 'refused' : 'classifier_error', { stage: 'classifier' });
      return verdict === 'no'
        ? textResponse(REFUSAL, 'refusal', { scope: 'classifier', verdict: 'refused', sources: 0 })
        : textResponse(UNAVAILABLE, 'unavailable', {
            scope: 'classifier',
            verdict: 'unavailable',
            sources: 0,
          });
    }
  }
  const chunks = gate.chunks;
  const resolvedMcp =
    mcpContext ?? (gate.kind === 'classify' ? await loadMcpContext?.() : undefined);
  return streamAnswer(
    {
      scope: gate.kind === 'classify' ? 'classifier' : 'meta',
      system: genui ? genuiSystemPrompt : systemPrompt,
      genui,
      maxOutputTokens: genui ? MAX_GENUI_OUTPUT_TOKENS : undefined,
      messages: buildMessages(turns, question, chunks, resolvedMcp),
      sources: chunks,
      refusal: REFUSAL,
      unavailable: UNAVAILABLE,
      signAnswer,
    },
    models,
    deps,
    abortSignal,
  );
}

export interface PostChatInput {
  mode: 'ask' | 'summary';
  note: PostNote;
  /** Required for `ask`; already sanitized by the endpoint. */
  question?: string;
  /** Summary mode only: receives the guarded text of a completed summary so it can be cached. */
  onSummary?: (text: string) => Promise<void>;
}

/**
 * Post scope. Summary skips the classifier (the server chose the note, not the reader) and uses the
 * note alone. Ask always goes through the classifier with a note-aware input, then answers from the
 * whole note with up to two other pages as a labelled fallback.
 */
export async function runPostChat(
  input: PostChatInput,
  deps: PipelineDeps,
  abortSignal?: AbortSignal,
): Promise<Response> {
  const { models, onEvent } = deps;
  const { note, mode } = input;
  if (models.length === 0)
    return textResponse(POST_UNAVAILABLE, 'unavailable', {
      scope: 'post',
      verdict: 'unavailable',
      sources: 0,
    });

  const self = { title: note.title, url: postUrl(note), text: noteText(note) };
  const prose = noteProseText(note);

  if (mode === 'summary')
    return streamAnswer(
      {
        scope: 'post',
        system: postSummarySystemPrompt,
        messages: [{ role: 'user', content: `${postContextBlock(self)}\n\nWrite the summary.` }],
        sources: [noteSource(note)],
        allowedTexts: [prose],
        refusal: postRefusal(note.title),
        unavailable: POST_UNAVAILABLE,
        onAnswered: input.onSummary,
      },
      models,
      deps,
      abortSignal,
    );

  const question = input.question ?? '';
  const verdict = await classifyScope(
    models,
    question,
    [note.title],
    postClassifierInput(question, note.title, noteHeadings(note)),
  );
  if (verdict !== 'yes') {
    onEvent?.(verdict === 'no' ? 'refused' : 'classifier_error', {
      stage: 'classifier',
      scope: 'post',
    });
    return verdict === 'no'
      ? textResponse(postRefusal(note.title), 'refusal', {
          scope: 'post',
          verdict: 'refused',
          sources: 0,
        })
      : textResponse(POST_UNAVAILABLE, 'unavailable', {
          scope: 'post',
          verdict: 'unavailable',
          sources: 0,
        });
  }
  const { related, facts } = fallbackChunks(note, question, deps.index);
  return streamAnswer(
    {
      scope: 'post',
      system: postAskSystemPrompt,
      messages: [
        {
          role: 'user',
          content: `${postContextBlock(self, related, facts)}\n\nQuestion: ${question}`,
        },
      ],
      sources: [noteSource(note), ...related],
      allowedTexts: [prose, ...facts.map((c) => c.text)],
      refusal: postRefusal(note.title),
      unavailable: POST_UNAVAILABLE,
    },
    models,
    deps,
    abortSignal,
  );
}

/** A cached summary replayed as the normal stream; no model call. */
export function replaySummary(text: string, note: PostNote): Response {
  const source = noteSource(note);
  const stream = createUIMessageStream<ChatUIMessage>({
    execute({ writer }) {
      writer.write({
        type: 'data-trace',
        id: 'trace',
        data: {
          scope: 'post',
          verdict: 'answered',
          sources: 1,
          provider: 'cache',
          guard: 'passed',
        },
      });
      writer.write({ type: 'text-start', id: 't' });
      writer.write({ type: 'text-delta', id: 't', delta: text });
      writer.write({ type: 'text-end', id: 't' });
      writer.write({
        type: 'source-url',
        sourceId: source.id,
        url: `https://piyushmehta.com${source.url}`,
        title: source.title,
      });
    },
  });
  return createUIMessageStreamResponse({
    stream,
    headers: { ...NO_STORE, 'X-Chat-Source': 'cache' },
  });
}
