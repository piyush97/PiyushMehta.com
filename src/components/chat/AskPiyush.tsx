import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ChatTrace, ChatUIMessage } from '../../utils/chat/pipeline';
import { langToMarkdown } from '../../utils/chat/openui-text';
import { HANDOFF_KEY, buildHandoff } from '../../utils/contact-handoff';
const Answer = lazy(() => import('./Answer'));
const OpenUIAnswer = lazy(() => import('./OpenUIAnswer'));
import { useAskPiyush } from './useAskPiyush';

const MAX = 500;
const SUGGESTIONS = [
  'What does Piyush do at Tundra?',
  'Tell me about RoastTube',
  'Tell me about FocusTube',
  'What has Piyush written about AI agents?',
  'How can I contact Piyush?',
];

interface Source {
  url: string;
  title?: string;
}

const Arrow = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
const Stop = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="5" y="5" width="14" height="14" rx="2" />
  </svg>
);
const Tick = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

function errorCopy(error: Error): string {
  const status = (error as { statusCode?: number }).statusCode;
  if (status === 429)
    return 'Too many questions in a short time, or today’s free capacity is used up. Try again in a bit.';
  if (status === 401 || status === 403) return 'Your session expired. Send the message again.';
  if (status === 503)
    return 'Ask Piyush is offline right now. The contact page still reaches Piyush directly.';
  return 'Something went wrong on my side. Your question was not answered; try again.';
}

const SCOPE_LABEL: Record<ChatTrace['scope'], string> = {
  meta: 'Greeting',
  classifier: 'Classifier: about Piyush',
  unavailable: 'Model unavailable',
  post: 'Article note',
};

const STATE_TEXT = {
  done: 'done',
  active: 'in progress',
  idle: 'not run',
  blocked: 'blocked',
} as const;

const MCP_DATA_KINDS = [
  'profile summary',
  'top 8 non-archived repos',
  'latest 5 RSS posts',
  'curated decisions',
] as const;

const OPTION_COPY = {
  mcp: {
    label: 'Attach my MCP',
    composerDesc:
      'Reads profile-mcp data in-process (profile, GitHub repos, RSS posts, curated decisions): github.com and blog citations, no extra request to /mcp, cost, or tracking; cache misses fetch GitHub/RSS (2.5s). Off uses this site’s own pages.',
    railDesc:
      'Live GitHub repos, RSS posts, and curated decisions in-process (plus profile). Off uses site pages only.',
    defaultState: 'On by default',
    flow: 'Attach → live lookup → cited answer',
    withItems: [
      'Reads the same live data the public MCP server (piyushmehta.com/mcp, 10 tools) exposes, in-process — without calling the MCP server or its tools.',
      'No request to /mcp or back to this site (no self-fetch loop), no extra cost, and no tracking; on cache miss, the server may fetch GitHub or RSS directly (2.5s deadline).',
      'Keyword-routes your question to 1 of 4 loaders alongside the static chat index, falling back to the index if a lookup fails or times out.',
    ],
    withoutItems: [
      'Uses only this site’s indexed pages (static chat index).',
      'Still grounded and cited, without live GitHub stats, recent pushes, or newer RSS posts.',
    ],
    examples: [
      {
        mode: 'MCP on',
        question: 'Which of Piyush’s repos use TypeScript and were pushed recently?',
      },
      {
        mode: 'MCP on',
        question: 'What are Piyush’s latest posts?',
      },
      {
        mode: 'MCP on',
        question: 'Why did he build agentgate?',
      },
      {
        mode: 'MCP off',
        question: 'What does Piyush do?',
      },
    ],
    changes:
      'Freshness and source types (adds 1 of the 4 live data kinds alongside static site pages).',
    staysSame:
      'Scope (Piyush only), safety checks, output guard, refusal rules, and cost (no /mcp request or tracking).',
  },
  cards: {
    label: 'Structured cards (experimental)',
    composerDesc:
      'Renders answers as structured cards (facts, bullets, and links) with OpenUI Lang instead of plain Markdown. Experimental — if rendering fails, it falls back to Markdown.',
    railDesc:
      'OpenUI Lang cards (facts, bullets, Sources) instead of plain Markdown. Experimental; falls back to Markdown if needed.',
    defaultState: 'Off by default',
    flow: 'Question → structured render → fallback',
    withItems: [
      'Asks the model for OpenUI Lang using Answer, Fact, Bullet, and Link components.',
      'Renders a card with a title, labeled facts, short bullets, and links under Sources.',
      'Experimental: unrenderable replies fall back to plain Markdown.',
    ],
    withoutItems: [
      'Renders plain Markdown prose with inline links.',
      'Same facts and sources, with no card parser.',
    ],
    examples: [
      {
        mode: 'Cards on',
        question: 'Tell me about FocusTube',
      },
      {
        mode: 'Cards on',
        question: 'How can I contact Piyush?',
      },
      {
        mode: 'Cards off',
        question: 'What did he write about AI agents?',
      },
    ],
    changes: 'Presentation only (card with a Sources section instead of plain Markdown prose).',
    staysSame:
      'Facts, source material, scope, safety checks, output guard, and refusal rules. Cards never invent content.',
    fallback:
      "Unrenderable replies switch to plain Markdown with: “Cards couldn't render, so this answer is shown as text.” Cut-off or guard-blocked replies also display as plain text.",
  },
} as const;

function OptionGuideItem({
  title,
  defaultState,
  flow,
  withItems,
  withoutItems,
  examples,
  changes,
  staysSame,
  fallback,
  loaders,
}: {
  title: string;
  defaultState: string;
  flow: string;
  withItems: readonly string[];
  withoutItems: readonly string[];
  examples: readonly { mode: string; question: string }[];
  changes: string;
  staysSame: string;
  fallback?: string;
  loaders?: readonly string[];
}) {
  return (
    <div className="ask__about-item">
      <dt>
        <span>{title}</span>
        <span className="ask__about-default">{defaultState}</span>
      </dt>
      <dd>
        <div className="ask__about-grid">
          <div>
            <p className="ask__about-subhead">With it on</p>
            <ul className="ask__about-bullets">
              {withItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="ask__about-subhead">With it off</p>
            <ul className="ask__about-bullets">
              {withoutItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
        <div>
          <p className="ask__about-subhead">Example questions to try</p>
          <ul className="ask__about-examples" role="list">
            {examples.map((ex) => (
              <li key={ex.question}>
                <span className="ask__about-tag">{ex.mode}</span>
                <span>“{ex.question}”</span>
              </li>
            ))}
          </ul>
        </div>
        {loaders && (
          <div>
            <p className="ask__about-subhead">4 data kinds read in-process</p>
            <ul className="ask__about-tools" role="list">
              {loaders.map((loader) => (
                <li key={loader}>
                  <code>{loader}</code>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="ask__about-meta">
          <strong>What changes:</strong> {changes}
        </p>
        <p className="ask__about-meta">
          <strong>What stays the same:</strong> {staysSame}
        </p>
        {fallback && (
          <p className="ask__about-meta">
            <strong>Fallback:</strong> {fallback}
          </p>
        )}
        <p className="ask__how">
          <span className="ask__how-label">How it works:</span> {flow}
        </p>
      </dd>
    </div>
  );
}

function partsOf(m: ChatUIMessage) {
  const text = m.parts
    .filter((p) => p.type === 'text')
    .map((p) => (p as { text: string }).text)
    .join('');
  const sources = m.parts.filter((p) => p.type === 'source-url') as unknown as Source[];
  const trace = (m.parts.find((p) => p.type === 'data-trace') as { data?: ChatTrace } | undefined)
    ?.data;
  return { text, sources, trace };
}

/** One row of the evidence panel. `state` reflects what the pipeline has actually reported. */
function Step({
  state,
  label,
  detail,
}: {
  state: 'done' | 'active' | 'idle' | 'blocked';
  label: string;
  detail?: string;
}) {
  return (
    <li className={`ask-step ask-step--${state}`}>
      <span className="ask-step__mark" aria-hidden="true">
        {state === 'done' && <Tick />}
      </span>
      <span className="ask-step__label">
        {label}
        <span className="sr-only">: {STATE_TEXT[state]}</span>
      </span>
      {detail && <span className="ask-step__detail">{detail}</span>}
    </li>
  );
}

function EvidenceSteps({
  trace,
  hasText,
  isLive,
}: {
  trace?: ChatTrace;
  hasText: boolean;
  isLive: boolean;
}) {
  const refused = trace?.verdict === 'refused';
  const answeredNow = trace?.verdict === 'answered';
  return (
    <>
      <ol className="ask-steps">
        <Step
          state={trace || hasText ? 'done' : 'active'}
          label="Scope"
          detail={trace ? SCOPE_LABEL[trace.scope] : undefined}
        />
        <Step
          state={refused ? 'idle' : trace ? 'done' : 'idle'}
          label="Retrieval"
          detail={trace ? `${trace.sources} ${trace.sources === 1 ? 'page' : 'pages'}` : undefined}
        />
        <Step
          state={
            refused ? 'idle' : isLive ? 'active' : answeredNow && trace?.provider ? 'done' : 'idle'
          }
          label="Answer"
          detail={trace?.provider}
        />
        <Step
          state={
            trace?.guard === 'blocked'
              ? 'blocked'
              : trace?.guard === 'passed'
                ? 'done'
                : isLive
                  ? 'active'
                  : 'idle'
          }
          label="Output guard"
          detail={trace?.guard}
        />
      </ol>
      {trace?.verdict === 'interrupted' && (
        <p className="ask__rail-note">
          This answer stopped before it finished, so no sources are cited. Ask again for a complete
          answer.
        </p>
      )}
      {refused && (
        <p className="ask__rail-note">
          The classifier judged this outside what the assistant covers, so no answer was generated.
        </p>
      )}
    </>
  );
}

export default function AskPiyush({ siteKey }: { siteKey: string }) {
  const {
    messages,
    sendMessage,
    status,
    stop,
    error,
    clearError,
    regenerate,
    setMessages,
    turnstileHost,
    verifyError,
    historyError,
    genui,
    setGenui,
    mcp,
    setMcp,
  } = useAskPiyush(siteKey);
  const [hydrated, setHydrated] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(true);
  const [input, setInput] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  // Cards answers that fell back to Markdown; their trace must not claim cards.
  const [plainCards, setPlainCards] = useState<ReadonlySet<string>>(() => new Set());
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const mcpComposerId = useId();
  const mcpComposerDescId = useId();
  const cardsComposerId = useId();
  const cardsComposerDescId = useId();
  const mcpRailId = useId();
  const mcpRailDescId = useId();
  const cardsRailId = useId();
  const cardsRailDescId = useId();
  const busy = status === 'submitted' || status === 'streaming';
  // `busy` comes from the last render; a ref blocks a second Enter in the same tick.
  const inFlight = useRef(false);

  const answers = useMemo(() => messages.filter((m) => m.role === 'assistant'), [messages]);
  const active = answers.find((m) => m.id === picked) ?? answers.at(-1);
  const activeParts = active ? partsOf(active) : undefined;
  // The answer still streaming in, if any.
  const liveId = busy ? answers.at(-1)?.id : undefined;
  const activeIsLive = busy && active?.id === liveId;
  const waiting = busy && messages.at(-1)?.role === 'user';

  // Fragments never reach server logs. Prefill only; a link cannot spend quota.
  useEffect(() => {
    setHydrated(true);
    const q = new URLSearchParams(window.location.hash.slice(1)).get('q');
    if (!q) return;
    setInput(q.slice(0, MAX));
    inputRef.current?.focus({ preventScroll: true });
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (!el || messages.length === 0) return;
    const rect = el.getBoundingClientRect();
    const nearBottom = rect.bottom - window.innerHeight < 180;
    if (nearBottom || status === 'submitted') {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({
        top: Math.max(0, rect.bottom + window.scrollY - window.innerHeight + 140),
        behavior: reduced ? 'auto' : 'smooth',
      });
    }
  }, [messages, status]);

  function submit(text: string) {
    const q = text.trim();
    if (!q || busy || inFlight.current || q.length > MAX) return;
    inFlight.current = true;
    setInput('');
    setPicked(null);
    void sendMessage({ text: q }).finally(() => {
      inFlight.current = false;
    });
    inputRef.current?.focus({ preventScroll: true });
  }

  const t = activeParts?.trace;

  return (
    <section className="ask" aria-label="Ask Piyush">
      <div className="ask__main">
        <div
          ref={logRef}
          className="ask__log"
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          tabIndex={0}
        >
          {messages.length === 0 && (
            <div className="ask__empty">
              <h2>What would you like to know?</h2>
              <p>
                Every answer is built from pages on this site and links the page it came from.
                Anything about Piyush is fair game.
              </p>
              <ul className="ask__prompts">
                {SUGGESTIONS.map((s) => (
                  <li key={s}>
                    <button type="button" onClick={() => submit(s)} disabled={!hydrated || busy}>
                      <span>{s}</span>
                      <Arrow />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {messages.map((m, i) => {
            const { text, sources, trace } = partsOf(m);
            if (m.role === 'user') {
              return (
                <article key={m.id} className="ask__q" aria-label="You asked">
                  <p>{text}</p>
                </article>
              );
            }
            if (!text && sources.length === 0) return null;
            const isActive = active?.id === m.id;
            // Cards only for a complete, unblocked answer; blocked or cut-off Lang shows as text.
            const cards =
              trace?.genui === true && trace.verdict === 'answered' && trace.guard !== 'blocked';
            const readable = trace?.genui ? langToMarkdown(text) : text;
            return (
              <article
                key={m.id}
                className={`ask__a${isActive ? ' is-active' : ''}`}
                aria-label="Answer"
              >
                <Suspense fallback={<p>{readable}</p>}>
                  {cards ? (
                    <OpenUIAnswer
                      text={text}
                      isStreaming={m.id === liveId}
                      onFallback={() =>
                        setPlainCards((ids) => (ids.has(m.id) ? ids : new Set(ids).add(m.id)))
                      }
                    />
                  ) : (
                    <Answer text={readable} />
                  )}
                </Suspense>
                {cards && plainCards.has(m.id) && (
                  <p className="ask__card-fallback">
                    Cards couldn't render, so this answer is shown as text.
                  </p>
                )}
                {trace && (
                  <p className="ask__trace">
                    <span>{SCOPE_LABEL[trace.scope]}</span>
                    {trace.sources > 0 && (
                      <span>
                        {trace.sources} {trace.sources === 1 ? 'source' : 'sources'}
                      </span>
                    )}
                    {trace.provider && <span>{trace.provider}</span>}
                    {trace.guard && <span>guard {trace.guard}</span>}
                    {trace.verdict === 'interrupted' && <span>cut off</span>}
                    {cards && !plainCards.has(m.id) && <span>cards</span>}
                  </p>
                )}
                {sources.length > 0 && (
                  <ul className="ask__inline-sources" aria-label="Sources">
                    {sources.map((s) => (
                      <li key={s.url}>
                        <a href={s.url}>{s.title ?? s.url}</a>
                      </li>
                    ))}
                  </ul>
                )}
                {trace && (
                  <details className="ask__mobile-evidence">
                    <summary>
                      <span>Evidence</span>
                      <span>
                        {trace.sources > 0
                          ? `${trace.sources} ${trace.sources === 1 ? 'source' : 'sources'}`
                          : SCOPE_LABEL[trace.scope]}
                        {trace.guard ? ` · ${trace.guard}` : ''}
                      </span>
                    </summary>
                    <div className="ask__mobile-evidence__body">
                      <EvidenceSteps
                        trace={trace}
                        hasText={Boolean(text)}
                        isLive={m.id === liveId}
                      />
                    </div>
                  </details>
                )}
                {trace?.verdict === 'answered' && messages[i - 1]?.role === 'user' && (
                  <a
                    className="ask__contact"
                    href="/contact-me#contact-form"
                    onClick={() => {
                      try {
                        const handoff = buildHandoff(
                          partsOf(messages[i - 1]).text,
                          sources.map((s) => s.url),
                        );
                        sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(handoff));
                      } catch {
                        // Storage blocked: the link still opens an empty form.
                      }
                    }}
                  >
                    Write to Piyush about this
                  </a>
                )}
                {!isActive && (
                  <button
                    type="button"
                    className="ask__inspect"
                    aria-label={`Show evidence for answer ${answers.indexOf(m) + 1}`}
                    onClick={() => setPicked(m.id)}
                  >
                    Show evidence
                  </button>
                )}
              </article>
            );
          })}

          {waiting && (
            <div className="ask__a ask__thinking" role="status">
              <span className="ask__dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="sr-only">Ask Piyush is thinking</span>
            </div>
          )}

          {(error || verifyError) && (
            <div className="ask__error" role="alert">
              <p>{verifyError || (error ? errorCopy(error) : '')}</p>
              {!verifyError && (
                <button type="button" onClick={() => void regenerate()}>
                  Try again
                </button>
              )}
            </div>
          )}
        </div>

        {historyError && (
          <p className="ask__hint" role="status">
            {historyError}
          </p>
        )}

        <form
          className="ask__composer"
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
        >
          <label htmlFor="ask-input" className="sr-only">
            Your question about Piyush
          </label>
          <textarea
            id="ask-input"
            ref={inputRef}
            readOnly={!hydrated}
            value={input}
            rows={2}
            maxLength={MAX}
            placeholder="Ask about Piyush’s work…"
            aria-describedby={hintId}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit(input);
              }
            }}
          />
          <div className="ask__bar">
            <p id={hintId} className="ask__hint">
              Answers only about Piyush, one question at a time. AI can be wrong; check the sources.
              <span className="ask__count" aria-hidden="true">
                {input.length}/{MAX}
              </span>
            </p>
            <div className="ask__buttons">
              {messages.length > 0 && !busy && (
                <button
                  type="button"
                  className="ask__ghost"
                  onClick={() => {
                    setMessages([]);
                    setPlainCards(new Set());
                    clearError();
                    setPicked(null);
                    setInput('');
                    inputRef.current?.focus({ preventScroll: true });
                  }}
                >
                  New chat
                </button>
              )}
              {busy ? (
                <button
                  type="button"
                  className="ask__send"
                  onClick={() => void stop()}
                  aria-label="Stop generating"
                >
                  <Stop />
                  <span>Stop</span>
                </button>
              ) : (
                <button type="submit" className="ask__send" disabled={!input.trim()}>
                  <span>Ask</span>
                  <Arrow />
                </button>
              )}
            </div>
          </div>
          <details
            className="ask__prefs"
            open={prefsOpen}
            onToggle={(e) => setPrefsOpen(e.currentTarget.open)}
          >
            <summary>Display options</summary>
            <div className="ask__options" role="group" aria-label="Answer options">
              <div className="ask__option">
                <label className="ask__genui" htmlFor={mcpComposerId}>
                  <input
                    id={mcpComposerId}
                    type="checkbox"
                    checked={mcp}
                    disabled={!hydrated}
                    aria-describedby={mcpComposerDescId}
                    onChange={(e) => setMcp(e.target.checked)}
                  />
                  <span>{OPTION_COPY.mcp.label}</span>
                </label>
                <p id={mcpComposerDescId} className="ask__option-desc">
                  {OPTION_COPY.mcp.composerDesc}
                </p>
                <p className="ask__mcp-note">
                  Same data as https://piyushmehta.com/mcp — profile-mcp 1.1.0, 10 tools
                </p>
              </div>
              <div className="ask__option">
                <label className="ask__genui" htmlFor={cardsComposerId}>
                  <input
                    id={cardsComposerId}
                    type="checkbox"
                    checked={genui}
                    disabled={!hydrated}
                    aria-describedby={cardsComposerDescId}
                    onChange={(e) => setGenui(e.target.checked)}
                  />
                  <span>{OPTION_COPY.cards.label}</span>
                </label>
                <p id={cardsComposerDescId} className="ask__option-desc">
                  {OPTION_COPY.cards.composerDesc}
                </p>
              </div>
            </div>
            <details className="ask__about">
              <summary>About these options</summary>
              <div className="ask__about-panel">
                <p className="ask__about-overview">
                  Both toggles are independent and persist in this browser (localStorage). Attach my
                  MCP keeps the same assistant scope either way; Structured cards only change
                  presentation, not facts.
                </p>
                <dl className="ask__about-list">
                  <OptionGuideItem
                    title={OPTION_COPY.mcp.label}
                    defaultState={OPTION_COPY.mcp.defaultState}
                    flow={OPTION_COPY.mcp.flow}
                    withItems={OPTION_COPY.mcp.withItems}
                    withoutItems={OPTION_COPY.mcp.withoutItems}
                    examples={OPTION_COPY.mcp.examples}
                    changes={OPTION_COPY.mcp.changes}
                    staysSame={OPTION_COPY.mcp.staysSame}
                    loaders={MCP_DATA_KINDS}
                  />
                  <OptionGuideItem
                    title={OPTION_COPY.cards.label}
                    defaultState={OPTION_COPY.cards.defaultState}
                    flow={OPTION_COPY.cards.flow}
                    withItems={OPTION_COPY.cards.withItems}
                    withoutItems={OPTION_COPY.cards.withoutItems}
                    examples={OPTION_COPY.cards.examples}
                    changes={OPTION_COPY.cards.changes}
                    staysSame={OPTION_COPY.cards.staysSame}
                    fallback={OPTION_COPY.cards.fallback}
                  />
                </dl>
              </div>
            </details>
          </details>
        </form>
      </div>

      <aside className="ask__rail" aria-label="Evidence for the selected answer">
        <h2>Evidence</h2>
        {!active && !waiting ? (
          <p className="ask__rail-empty">
            Sources and checks for each answer appear here. Nothing is shown that the server did not
            report.
          </p>
        ) : (
          <>
            <EvidenceSteps trace={t} hasText={Boolean(activeParts?.text)} isLive={activeIsLive} />
            {activeParts && activeParts.sources.length > 0 && (
              <>
                <h3>Read the source</h3>
                <ul className="ask__sources">
                  {activeParts.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url}>
                        <strong>{s.title ?? s.url}</strong>
                        <span>{s.url.replace('https://piyushmehta.com', '')}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        <div className="ask__rail-prefs">
          <h3>Options</h3>
          <div className="ask__rail-option">
            <label className="ask__genui" htmlFor={mcpRailId}>
              <input
                id={mcpRailId}
                type="checkbox"
                checked={mcp}
                disabled={!hydrated}
                aria-describedby={mcpRailDescId}
                onChange={(e) => setMcp(e.target.checked)}
              />
              <span>{OPTION_COPY.mcp.label}</span>
            </label>
            <p id={mcpRailDescId} className="ask__rail-option-desc">
              {OPTION_COPY.mcp.railDesc}
            </p>
          </div>
          <div className="ask__rail-option">
            <label className="ask__genui" htmlFor={cardsRailId}>
              <input
                id={cardsRailId}
                type="checkbox"
                checked={genui}
                disabled={!hydrated}
                aria-describedby={cardsRailDescId}
                onChange={(e) => setGenui(e.target.checked)}
              />
              <span>{OPTION_COPY.cards.label}</span>
            </label>
            <p id={cardsRailDescId} className="ask__rail-option-desc">
              {OPTION_COPY.cards.railDesc}
            </p>
          </div>
        </div>
      </aside>
      <div ref={turnstileHost} className="ask__turnstile" />
    </section>
  );
}
