import { getRateLimitKey } from '../request-security';
import { captureException } from '@sentry/astro';
import { sanitizeUserText } from './sanitize';
import type { ChatMessage, SignedTurn } from './schema';

/** Turnstile verification. Returns true only on an explicit success from Cloudflare. */
export const TURNSTILE_ACTION = 'chat-session';

/** True only on explicit success for the expected action and a deployment hostname. */
export async function verifyTurnstile(
  secret: string,
  token: string,
  ip: string,
  expectedHostname: string,
  fetchFn: typeof fetch = fetch,
  expectedAction = TURNSTILE_ACTION,
): Promise<boolean> {
  if (!token || token.length > 2048 || !expectedHostname) return false;
  try {
    const res = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      captureException(new Error(`Turnstile verification unavailable (HTTP ${res.status}).`));
      return false;
    }
    const data = (await res.json()) as { success?: boolean; action?: string; hostname?: string };
    return (
      data.success === true && data.action === expectedAction && data.hostname === expectedHostname
    );
  } catch (err) {
    captureException(new Error('Turnstile verification unavailable.', { cause: err }));
    return false;
  }
}

const enc = new TextEncoder();
const b64 = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export const SESSION_TTL_MS = 30 * 60 * 1000;

/** Token format: `<expiryMs>.<ipHash>.<sig>`; bound to client IP so it cannot be replayed elsewhere. */
export async function signSession(secret: string, ip: string, now = Date.now()): Promise<string> {
  const exp = now + SESSION_TTL_MS;
  const ipHash = (await hmac(secret, `ip:${getRateLimitKey(ip)}`)).slice(0, 16);
  return `${exp}.${ipHash}.${await hmac(secret, `${exp}.${ipHash}`)}`;
}

export async function verifySession(
  secret: string,
  token: string,
  ip: string,
  now = Date.now(),
): Promise<boolean> {
  const [exp, ipHash, sig] = token.split('.');
  if (!exp || !ipHash || !sig || !/^\d{10,15}$/.test(exp)) return false;
  if (Number(exp) < now) return false;
  const expectedSig = await hmac(secret, `${exp}.${ipHash}`);
  const expectedIp = (await hmac(secret, `ip:${getRateLimitKey(ip)}`)).slice(0, 16);
  return timingSafeEqual(sig, expectedSig) && timingSafeEqual(ipHash, expectedIp);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Follow-up context. The server signs each completed answer together with the question it
 * answered, so a later request may replay the pair as history. Client-sent turns are otherwise
 * untrusted: a forged assistant turn could put words in the assistant's mouth. Binding the
 * signature to the client network (like the session) keeps a stolen pair from being replayed
 * elsewhere, and the expiry caps how long a pair stays usable.
 */
export const TURN_TTL_MS = 2 * 60 * 60 * 1000;

async function turnMac(secret: string, ip: string, exp: number, question: string, answer: string) {
  const ipKey = getRateLimitKey(ip);
  return hmac(
    secret,
    `turn:v1\n${exp}\n${ipKey}\n${question.length}:${question}\n${answer.length}:${answer}`,
  );
}

/** Token format: `<expiryMs>.<sig>`. */
export async function signTurn(
  secret: string,
  ip: string,
  question: string,
  answer: string,
  now = Date.now(),
): Promise<string> {
  const exp = now + TURN_TTL_MS;
  return `${exp}.${await turnMac(secret, ip, exp, question, answer)}`;
}

export async function verifyTurn(
  secret: string,
  token: string,
  ip: string,
  question: string,
  answer: string,
  now = Date.now(),
): Promise<boolean> {
  const [exp, sig, extra] = token.split('.');
  if (extra !== undefined || !exp || !sig || !/^\d{10,15}$/.test(exp)) return false;
  if (Number(exp) < now) return false;
  return timingSafeEqual(sig, await turnMac(secret, ip, Number(exp), question, answer));
}

/**
 * History for a follow-up: only pairs this server signed for this client network survive.
 * Anything unverifiable (forged, edited, expired, or from another network) is dropped, so the
 * question is still answered, just without that context.
 */
export async function verifiedHistory(
  secret: string,
  ip: string,
  turns: SignedTurn[],
  now = Date.now(),
): Promise<ChatMessage[]> {
  const out: ChatMessage[] = [];
  for (const turn of turns) {
    const question = sanitizeUserText(turn.question);
    if (await verifyTurn(secret, turn.sig, ip, question, turn.answer, now))
      out.push({ role: 'user', text: question }, { role: 'assistant', text: turn.answer });
  }
  return out;
}
