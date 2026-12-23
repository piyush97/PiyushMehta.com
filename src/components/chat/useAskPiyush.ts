import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import type { ChatUIMessage } from '../../utils/chat/pipeline';
import { MAX_CONTEXT_ANSWER_CHARS, MAX_CONTEXT_TURNS } from '../../utils/chat/schema';
import { isAllowedUrl } from '../../utils/chat/guard';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';

import { requestTurnstileToken } from '../../utils/turnstile';

const SESSION_REFRESH_MS = 25 * 60 * 1000;
const HISTORY_KEY = 'ask-piyush:chat:v1';
const GENUI_KEY = 'ask-piyush:genui:v1';
const MCP_KEY = 'ask-piyush:mcp:v1';
// Keep well under the ~5MB localStorage quota (shared with session + genui keys)
// so heavy usage doesn't hit QuotaExceededError and spam the save-error UI.
const MAX_HISTORY_SIZE = 200_000;
const savedMessages = z.array(
  z.object({
    id: z.string().max(200),
    role: z.enum(['user', 'assistant']),
    parts: z
      .array(
        z.discriminatedUnion('type', [
          z.object({ type: z.literal('text'), text: z.string().max(10_000) }),
          z.object({
            type: z.literal('source-url'),
            sourceId: z.string(),
            url: z.string().refine(isAllowedUrl),
            title: z.string().optional(),
          }),
          z.object({
            type: z.literal('data-turn'),
            id: z.string().optional(),
            data: z.object({ sig: z.string().max(200) }),
          }),
          z.object({
            type: z.literal('data-trace'),
            id: z.string().optional(),
            data: z.object({
              scope: z.enum(['meta', 'classifier', 'unavailable', 'post']),
              verdict: z.enum(['answered', 'refused', 'unavailable', 'interrupted']),
              sources: z.number().int().min(0),
              provider: z.string().optional(),
              guard: z.enum(['passed', 'blocked']).optional(),
              genui: z.boolean().optional(),
            }),
          }),
        ]),
      )
      .max(100),
  }),
);

const textOf = (m: ChatUIMessage) =>
  m.parts
    .filter((p) => p.type === 'text')
    .map((p) => (p as { text: string }).text)
    .join('');

/**
 * The latest question/answer pairs the server signed, oldest first. The server verifies each
 * signature and ignores the rest, so a follow-up can say "it" without the client being trusted.
 */
export function signedContext(messages: ChatUIMessage[]) {
  const pairs: { question: string; answer: string; sig: string }[] = [];
  for (let i = 1; i < messages.length; i++) {
    const [asked, answered] = [messages[i - 1], messages[i]];
    if (asked.role !== 'user' || answered.role !== 'assistant') continue;
    const turn = answered.parts.find((p) => p.type === 'data-turn') as
      | { data?: { sig?: string } }
      | undefined;
    const [question, answer] = [textOf(asked), textOf(answered)];
    if (turn?.data?.sig && answer.length <= MAX_CONTEXT_ANSWER_CHARS)
      pairs.push({ question, answer, sig: turn.data.sig });
  }
  return pairs.slice(-MAX_CONTEXT_TURNS);
}

/** Wraps useChat with Turnstile -> session-token handshake. */
export function useAskPiyush(siteKey: string) {
  const session = useRef<{ token: string; at: number } | null>(null);
  const pending = useRef<Promise<string> | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const [verifyError, setVerifyError] = useState('');
  const [genuiState, setGenuiState] = useState(false);
  // The transport is memoized once, so the request body reads the toggles through refs.
  const genuiRef = useRef(false);
  const mcpRef = useRef(true);
  const [mcpState, setMcpState] = useState(true);
  const setMcp = useCallback((on: boolean) => {
    mcpRef.current = on;
    setMcpState(on);
    try {
      // On is the default, so off must be stored: a missing key reads back as on.
      localStorage.setItem(MCP_KEY, on ? '1' : '0');
    } catch {
      // Storage blocked: the toggle applies to this visit only.
    }
  }, []);
  const setGenui = useCallback((on: boolean) => {
    genuiRef.current = on;
    setGenuiState(on);
    try {
      if (on) localStorage.setItem(GENUI_KEY, '1');
      else localStorage.removeItem(GENUI_KEY);
    } catch {
      // Storage blocked: the toggle applies to this visit only.
    }
  }, []);

  const getSession = useCallback(async (): Promise<string> => {
    const cur = session.current;
    if (cur && Date.now() - cur.at < SESSION_REFRESH_MS) return cur.token;
    pending.current ??= (async () => {
      try {
        const el = host.current;
        if (!el) throw new Error('turnstile');
        let key = siteKey;
        if (!key) {
          const config = await fetch('/api/chat/session', { signal: AbortSignal.timeout(10_000) });
          if (!config.ok) throw new Error(String(config.status));
          const data = (await config.json()) as { siteKey?: unknown };
          if (typeof data.siteKey !== 'string') throw new Error('turnstile');
          key = data.siteKey;
        }
        const turnstileToken = await requestTurnstileToken(el, key, 'chat-session');
        const res = await fetch('/api/chat/session', {
          method: 'POST',
          signal: AbortSignal.timeout(20_000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: turnstileToken }),
        });
        if (!res.ok) throw new Error(String(res.status));
        const { session: token } = (await res.json()) as { session: string };
        session.current = { token, at: Date.now() };
        setVerifyError('');
        return token;
      } catch (error) {
        setVerifyError(
          error instanceof Error && error.message === '503'
            ? 'Chat is temporarily unavailable. Try again later.'
            : 'Could not verify your browser. Reload the page and try again.',
        );
        throw new Error('verify');
      } finally {
        pending.current = null;
      }
    })();
    return pending.current;
  }, [siteKey]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<ChatUIMessage>({
        api: '/api/chat',
        // A session is bound to the client IP; after a network change the server answers 401,
        // so drop the cached token and retry once with a fresh one.
        fetch: async (input, init) => {
          const send = async () =>
            fetch(input, {
              ...init,
              headers: {
                ...(init?.headers as Record<string, string>),
                'x-chat-session': await getSession(),
              },
            });
          const res = await send();
          if (res.status !== 401) return res;
          session.current = null;
          return send();
        },
        // Only the new question plus server-signed earlier pairs are sent; the server verifies them.
        prepareSendMessagesRequest: ({ messages }) => ({
          body: {
            genui: genuiRef.current || undefined,
            mcp: mcpRef.current || undefined,
            context: signedContext(messages.slice(0, -1)),
            messages: messages.slice(-1).map((m) => ({
              role: m.role,
              parts: m.parts
                .filter((p) => p.type === 'text')
                .map((p) => ({ type: 'text', text: (p as { text: string }).text })),
            })),
          },
        }),
      }),
    [getSession],
  );

  const chat = useChat<ChatUIMessage>({ transport });
  const { messages, setMessages } = chat;
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyError, setHistoryError] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      if (saved) {
        if (saved.length > MAX_HISTORY_SIZE) throw new Error('history too large');
        setMessages(savedMessages.parse(JSON.parse(saved)));
      }
    } catch {
      setHistoryError('Saved chat history could not be restored in this browser.');
    }
    setHistoryLoaded(true);
  }, [setMessages]);

  useEffect(() => {
    if (!historyLoaded) return;
    try {
      if (messages.length) {
        const saved = JSON.stringify(messages.map(({ id, role, parts }) => ({ id, role, parts })));
        if (saved.length > MAX_HISTORY_SIZE) throw new Error('history too large');
        localStorage.setItem(HISTORY_KEY, saved);
      } else {
        localStorage.removeItem(HISTORY_KEY);
      }
    } catch {
      setHistoryError(
        messages.length
          ? 'Chat history could not be saved. Keep this page open to retain it.'
          : 'Saved chat history could not be cleared in this browser.',
      );
    }
  }, [messages, historyLoaded]);

  useEffect(() => {
    try {
      const cards = localStorage.getItem(GENUI_KEY) === '1';
      genuiRef.current = cards;
      setGenuiState(cards);
      const mcp = localStorage.getItem(MCP_KEY) !== '0';
      mcpRef.current = mcp;
      setMcpState(mcp);
    } catch {
      // Storage blocked: MCP attach defaults on for this visit.
    }
  }, []);

  return {
    ...chat,
    turnstileHost: host,
    verifyError,
    historyError,
    genui: genuiState,
    setGenui,
    mcp: mcpState,
    setMcp,
  };
}
