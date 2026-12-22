  import { parseAnswer, type Inline } from '../utils/chat/answer-text';
  import { isAllowedUrl } from '../utils/chat/guard';
  // Type-only: a value import would pull the AI SDK pipeline into the browser bundle.
  import type { ChatTrace } from '../utils/chat/pipeline';
  import { requestTurnstileToken } from '../utils/turnstile';

  const SESSION_KEY = 'post-ask:session:v1';
  const SESSION_REFRESH_MS = 25 * 60 * 1000;
  const MAX_QUESTION = 500;

  class HttpError extends Error {
    constructor(readonly status: number) {
      super(String(status));
    }
  }

  const COPY = {
    rate: 'Too many questions in a short time, or today’s free capacity is used up. Try again in a bit.',
    session: 'Your session expired. Send the message again.',
    offline: 'The assistant is offline right now. The full note is still above.',
    verify: 'Could not verify your browser. Reload the page and try again.',
    other: 'Something went wrong on my side. Your question was not answered; try again.',
    summaryDown: 'No summary right now. The description above is still accurate.',
  } as const;

  const errorCopy = (e: unknown): string => {
    const status = e instanceof HttpError ? e.status : 0;
    if (status === 429) return COPY.rate;
    if (status === 401 || status === 403) return COPY.session;
    if (status === 503) return COPY.offline;
    if (e instanceof Error && e.message === 'verify') return COPY.verify;
    return COPY.other;
  };

  let siteKey: Promise<string> | undefined;
  const getSiteKey = () =>
    (siteKey ??= (async () => {
      const res = await fetch('/api/chat/config', { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new HttpError(res.status);
      const data = (await res.json()) as { siteKey?: unknown };
      if (typeof data.siteKey !== 'string' || !data.siteKey) throw new Error('verify');
      return data.siteKey;
    })().catch((e) => {
      siteKey = undefined;
      throw e;
    }));

  const readStored = (): string | null => {
    try {
      const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as { token?: string; at?: number } | null;
      return v?.token && v.at && Date.now() - v.at < SESSION_REFRESH_MS ? v.token : null;
    } catch {
      return null;
    }
  };
  const store = (token: string | null) => {
    try {
      if (token) sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, at: Date.now() }));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage unavailable: the session just is not shared between articles */
    }
  };

  let pendingSession: Promise<string> | undefined;
  async function getSession(host: HTMLElement): Promise<string> {
    const cached = readStored();
    if (cached) return cached;
    pendingSession ??= (async () => {
      try {
        const key = await getSiteKey();
        const token = await requestTurnstileToken(host, key, 'chat-session');
        const res = await fetch('/api/chat/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) throw new HttpError(res.status);
        const { session } = (await res.json()) as { session: string };
        store(session);
        return session;
      } catch (e) {
        // A 503 means chat is not configured; everything else is a failed browser check.
        throw e instanceof HttpError && e.status === 503 ? e : new Error('verify');
      } finally {
        pendingSession = undefined;
      }
    })();
    return pendingSession;
  }

  type StreamEvent = {
    type: string;
    delta?: string;
    data?: ChatTrace;
    url?: string;
    title?: string;
    errorText?: string;
  };

  async function readStream(res: Response, on: (event: StreamEvent) => void) {
    if (!res.body) throw new Error('empty');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replaceAll('\r\n', '\n');
      let at: number;
      while ((at = buffer.indexOf('\n\n')) >= 0) {
        const chunk = buffer.slice(0, at);
        buffer = buffer.slice(at + 2);
        for (const line of chunk.split('\n')) {
          if (!line.startsWith('data: ') || line === 'data: [DONE]') continue;
          let event: StreamEvent;
          try {
            event = JSON.parse(line.slice(6)) as StreamEvent;
          } catch {
            continue; /* keepalive or partial line */
          }
          // Outside the parse guard: a handler that throws (stream `error`) must reach the caller.
          on(event);
        }
      }
    }
  }

  function renderInline(parent: Node, parts: Inline[]) {
    for (const part of parts) {
      if (part.type === 'text') parent.appendChild(document.createTextNode(part.text));
      else if (part.type === 'bold' || part.type === 'code') {
        const el = document.createElement(part.type === 'bold' ? 'strong' : 'code');
        el.textContent = part.text;
        parent.appendChild(el);
      } else if (isAllowedUrl(part.href)) {
        const a = document.createElement('a');
        a.textContent = part.text;
        const url = new URL(part.href);
        if (/^(www\.)?piyushmehta\.com$/.test(url.hostname)) a.href = url.pathname + url.search + url.hash;
        else {
          a.href = part.href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        parent.appendChild(a);
      } else parent.appendChild(document.createTextNode(part.text));
    }
  }

  /** DOM nodes only, never innerHTML. */
  function renderAnswer(target: HTMLElement, text: string) {
    const nodes = parseAnswer(text).map((block) => {
      if (block.type === 'paragraph') {
        const p = document.createElement('p');
        renderInline(p, block.inline);
        return p;
      }
      const ul = document.createElement('ul');
      for (const item of block.items) {
        const li = document.createElement('li');
        renderInline(li, item);
        ul.appendChild(li);
      }
      return ul;
    });
    target.replaceChildren(...nodes);
  }

  function traceText(t: ChatTrace): string {
    const parts = [t.scope === 'post' ? 'Scope: this note' : `Scope: ${t.scope}`];
    parts.push(
      t.verdict === 'refused'
        ? 'Refused: outside this note and Piyush’s work'
        : t.verdict === 'answered'
          ? 'Answered'
          : t.verdict === 'interrupted'
            ? 'Interrupted'
            : 'Unavailable',
    );
    if (t.provider) parts.push(`Provider: ${t.provider === 'cache' ? 'cached summary' : t.provider}`);
    if (t.guard) parts.push(`Guard: ${t.guard}`);
    return parts.join(' · ');
  }

  function initPostAsk() {
    const root = document.querySelector<HTMLElement>('[data-post-ask]');
    if (!root || root.dataset.initialized === 'true') return;
    root.dataset.initialized = 'true';

    const slug = root.dataset.slug ?? '';
    const title = root.dataset.title ?? '';
    const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
    const trigger = q<HTMLAnchorElement>('[data-post-ask-trigger]');
    const panel = q('[data-post-ask-panel]');
    const body = q('[data-post-ask-body]');
    const clearBtn = q<HTMLButtonElement>('[data-post-ask-clear]');
    const summarizeBtn = q<HTMLButtonElement>('[data-post-ask-summarize]');
    const briefStatus = q('[data-post-ask-brief-status]');
    const brief = q('[data-post-ask-brief]');
    const retry = q<HTMLButtonElement>('[data-post-ask-retry]');
    const sectionsDisclosure = root.querySelector<HTMLDetailsElement>('[data-post-ask-sections-disclosure]');
    const thread = q('[data-post-ask-thread]');
    const error = q('[data-post-ask-error]');
    const form = q<HTMLFormElement>('[data-post-ask-form]');
    const input = q<HTMLTextAreaElement>('[data-post-ask-input]');
    const send = q<HTMLButtonElement>('[data-post-ask-send]');
    const stopBtn = q<HTMLButtonElement>('[data-post-ask-stop]');
    const handoffLink = q<HTMLAnchorElement>('[data-post-ask-handoff]');
    const turnstileHost = q('[data-post-ask-turnstile]');
    const live = q('[data-post-ask-live]');

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const controller = new AbortController();
    const { signal } = controller;
    let busy = false;
    let summaryState: 'idle' | 'loading' | 'done' | 'failed' = 'idle';
    let isOpen = false;
    let hideTimer = 0;
    let activeAskAbort: AbortController | null = null;
    let stoppedByUser = false;
    let latestQuestion = '';

    // The link is the no-JS path; with JS it becomes the disclosure button for the panel.
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', panel.id);

    const syncHandoff = () => {
      const activeText = input.value.trim() || latestQuestion;
      const prompt = activeText ? `Regarding "${title}": ${activeText}` : `About "${title}": `;
      handoffLink.href = `/ask#q=${encodeURIComponent(prompt)}`;
    };

    const showError = (message: string) => {
      error.textContent = message;
      error.hidden = !message;
    };
    const setBusy = (value: boolean) => {
      busy = value;
      for (const el of [send, ...root.querySelectorAll<HTMLElement>('[data-post-ask-section]')])
        el.setAttribute('aria-disabled', String(value));
      send.hidden = value;
      stopBtn.hidden = !value;
      send.textContent = value ? 'Answering…' : 'Send';
    };

    /** One POST with a single retry when the IP-bound session has gone stale. */
    async function post(payload: Record<string, unknown>, requestSignal: AbortSignal = signal): Promise<Response> {
      const send1 = async () =>
        fetch('/api/chat/post', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-chat-session': await getSession(turnstileHost) },
          body: JSON.stringify({ post: slug, ...payload }),
          signal: requestSignal,
        });
      let res = await send1();
      if (res.status === 401) {
        store(null);
        res = await send1();
      }
      if (!res.ok) throw new HttpError(res.status);
      return res;
    }

    async function loadSummary() {
      if (summaryState === 'loading' || summaryState === 'done') return;
      summaryState = 'loading';
      summarizeBtn.hidden = true;
      retry.hidden = true;
      briefStatus.hidden = false;
      briefStatus.textContent = 'Preparing the summary…';
      let text = '';
      let failed = false;
      let frame = 0;
      try {
        const res = await post({ mode: 'summary' });
        await readStream(res, (ev) => {
          if (ev.type === 'text-delta') {
            text += ev.delta ?? '';
            briefStatus.hidden = true;
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => renderAnswer(brief, text));
          } else if (ev.type === 'error') failed = true;
          // A cut-off summary is not a summary; offer a retry instead of half a sentence.
          else if (
            ev.type === 'data-trace' &&
            (ev.data?.verdict === 'unavailable' || ev.data?.verdict === 'interrupted')
          )
            failed = true;
        });
        cancelAnimationFrame(frame);
        if (failed || !text.trim()) throw new Error('summary');
        renderAnswer(brief, text);
        summaryState = 'done';
        live.textContent = 'Summary ready.';
      } catch (e) {
        if (signal.aborted) return;
        summaryState = 'failed';
        brief.replaceChildren();
        briefStatus.hidden = false;
        briefStatus.textContent = e instanceof HttpError || (e as Error).message === 'verify' ? errorCopy(e) : COPY.summaryDown;
        retry.hidden = false;
      }
    }

    function createTurnElement(questionText: string) {
      const turn = document.createElement('article');
      turn.className = 'post-ask__turn';
      turn.dataset.postAskTurn = '';

      const qEl = document.createElement('p');
      qEl.className = 'post-ask__question';
      qEl.dataset.postAskQuestion = '';
      qEl.textContent = questionText;

      const aEl = document.createElement('div');
      aEl.className = 'post-ask__prose';
      aEl.dataset.postAskAnswer = '';
      aEl.setAttribute('aria-busy', 'true');

      const sEl = document.createElement('ul');
      sEl.className = 'post-ask__sources';
      sEl.dataset.postAskSources = '';
      sEl.setAttribute('aria-label', 'Sources');

      const tEl = document.createElement('p');
      tEl.className = 'post-ask__trace';
      tEl.dataset.postAskTrace = '';

      turn.append(qEl, aEl, sEl, tEl);
      return { turn, aEl, sEl, tEl };
    }

    async function ask(raw: string) {
      const text = raw.trim().slice(0, MAX_QUESTION);
      if (!text || busy) return;
      latestQuestion = text;
      syncHandoff();
      setBusy(true);
      showError('');
      thread.hidden = false;
      clearBtn.hidden = false;

      const { turn, aEl, sEl, tEl } = createTurnElement(text);
      thread.appendChild(turn);
      turn.scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'auto' : 'smooth' });

      const askController = new AbortController();
      activeAskAbort = askController;
      stoppedByUser = false;
      const onParentAbort = () => askController.abort();
      signal.addEventListener('abort', onParentAbort, { once: true });

      let output = '';
      let frame = 0;
      try {
        const res = await post({ mode: 'ask', question: text }, askController.signal);
        await readStream(res, (ev) => {
          if (ev.type === 'text-delta') {
            output += ev.delta ?? '';
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => renderAnswer(aEl, output));
          } else if (ev.type === 'data-trace' && ev.data) tEl.textContent = traceText(ev.data);
          else if (ev.type === 'source-url' && ev.url && isAllowedUrl(ev.url)) {
            const path = new URL(ev.url).pathname;
            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = path;
            a.textContent = path === `/blog/${slug}` ? 'This note' : `Related: ${ev.title ?? path}`;
            li.appendChild(a);
            sEl.appendChild(li);
          } else if (ev.type === 'error') throw new Error('stream');
        });
        cancelAnimationFrame(frame);
        renderAnswer(aEl, output);
        live.textContent = 'Answer ready.';
        input.value = '';
        syncHandoff();
      } catch (e) {
        if (signal.aborted) return;
        cancelAnimationFrame(frame);
        if (stoppedByUser) {
          if (output) renderAnswer(aEl, output);
          tEl.textContent = tEl.textContent ? `${tEl.textContent} · Stopped` : 'Stopped.';
          live.textContent = 'Generation stopped.';
        } else {
          if (!output) {
            turn.remove();
            if (thread.children.length === 0) {
              thread.hidden = true;
              clearBtn.hidden = true;
            }
          }
          showError(errorCopy(e));
        }
      } finally {
        signal.removeEventListener('abort', onParentAbort);
        activeAskAbort = null;
        aEl.setAttribute('aria-busy', 'false');
        setBusy(false);
      }
    }

    const finishClose = () => {
      panel.hidden = true;
      trigger.hidden = false;
    };

    function open() {
      if (isOpen) return;
      isOpen = true;
      window.clearTimeout(hideTimer);
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      trigger.hidden = true;
      document.documentElement.dataset.postAsk = 'open';
      void panel.offsetHeight; // commit the closed state so the slide runs
      requestAnimationFrame(() => {
        if (!isOpen) return;
        panel.dataset.open = '';
        panel.focus({ preventScroll: true });
      });
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      delete panel.dataset.open;
      delete document.documentElement.dataset.postAsk;
      trigger.setAttribute('aria-expanded', 'false');
      trigger.hidden = false;
      trigger.focus();
      if (reduceMotion.matches) finishClose();
      else hideTimer = window.setTimeout(finishClose, 260);
    }

    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      open();
    });
    document.addEventListener(
      'click',
      (event) => {
        if (!(event.target instanceof Element)) return;
        const opener = event.target.closest('[data-open-post-ask]');
        if (!opener) return;
        event.preventDefault();
        open();
      },
      { signal, capture: true },
    );
    trigger.addEventListener('keydown', (event) => {
      if (event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
    q('[data-post-ask-close]').addEventListener('click', close);
    // Non-modal: Escape closes from anywhere on the page while the panel is open.
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && isOpen && !event.defaultPrevented) close();
      },
      { signal },
    );
    summarizeBtn.addEventListener('click', () => {
      void loadSummary();
    });
    retry.addEventListener('click', () => {
      summaryState = 'idle';
      void loadSummary();
    });
    clearBtn.addEventListener('click', () => {
      thread.replaceChildren();
      thread.hidden = true;
      clearBtn.hidden = true;
      latestQuestion = '';
      showError('');
      syncHandoff();
      input.focus();
    });
    stopBtn.addEventListener('click', () => {
      stoppedByUser = true;
      activeAskAbort?.abort();
    });
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-post-ask-section]'))
      button.addEventListener('click', () => {
        const heading = (button.dataset.postAskSection ?? '').slice(0, 120);
        if (sectionsDisclosure) sectionsDisclosure.open = false;
        void ask(`Explain the section "${heading}" of this note.`);
        body.scrollTo({ top: body.scrollHeight, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void ask(input.value);
    });
    input.addEventListener('input', syncHandoff);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
      }
    });

    document.addEventListener(
      'astro:before-swap',
      () => {
        controller.abort();
        window.clearTimeout(hideTimer);
        delete document.documentElement.dataset.postAsk;
      },
      { once: true },
    );
  }

  document.addEventListener('astro:page-load', initPostAsk);
  initPostAsk();
