import { z } from 'zod';
import { MAX_MESSAGE_CHARS } from './sanitize';

export const MAX_BODY_BYTES = 16 * 1024;
export const MAX_HISTORY_TURNS = 6;

const textPart = z.object({ type: z.literal('text'), text: z.string().max(4_000) }).strict();

const message = z.object({
  id: z.string().max(100).optional(),
  role: z.enum(['user', 'assistant']),
  parts: z.array(textPart).min(1).max(4),
});

export const chatRequestSchema = z.object({
  id: z.string().max(100).optional(),
  messages: z.array(message).min(1).max(40),
  trigger: z.string().max(50).optional(),
  messageId: z.string().max(100).optional(),
  turnstileToken: z.string().max(4_096).optional(),
  genui: z.boolean().optional(),
});

export type ChatMessage = { role: 'user' | 'assistant'; text: string };

/**
 * Validates the wire shape, then returns plain-text turns. The last turn must
 * be a user message within the length cap; older turns are trimmed to the window.
 */
export function parseChatRequest(raw: unknown):
  | {
      ok: true;
      history: ChatMessage[];
      question: string;
      turnstileToken?: string;
      genui?: boolean;
    }
  | { ok: false; reason: string } {
  const parsed = chatRequestSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'invalid_shape' };

  const turns: ChatMessage[] = parsed.data.messages.map((m) => ({
    role: m.role,
    text: m.parts.map((p) => p.text).join('\n'),
  }));

  const last = turns[turns.length - 1];
  if (last.role !== 'user') return { ok: false, reason: 'last_not_user' };
  if (last.text.trim().length === 0) return { ok: false, reason: 'empty' };
  if (last.text.length > MAX_MESSAGE_CHARS * 2) return { ok: false, reason: 'too_long' };

  return {
    ok: true,
    history: turns.slice(-MAX_HISTORY_TURNS - 1, -1),
    question: last.text,
    turnstileToken: parsed.data.turnstileToken,
    genui: parsed.data.genui,
  };
}

/** `POST /api/chat/post`. The slug only selects from the server's own artifacts. */
export const postChatRequestSchema = z
  .object({
    post: z.string().min(1).max(120),
    mode: z.enum(['ask', 'summary']),
    question: z
      .string()
      .max(MAX_MESSAGE_CHARS * 2)
      .optional(),
  })
  .strict();

export type PostChatRequest = z.infer<typeof postChatRequestSchema>;

export function parsePostChatRequest(
  raw: unknown,
): { ok: true; value: PostChatRequest } | { ok: false; reason: string } {
  const parsed = postChatRequestSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'invalid_shape' };
  if (parsed.data.mode === 'ask' && !parsed.data.question?.trim())
    return { ok: false, reason: 'empty' };
  return { ok: true, value: parsed.data };
}
