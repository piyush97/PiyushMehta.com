import React, { useState } from 'react';

/**
 * The guard in front of the vulnerable write in mod_http2's assign_headers(),
 * and the table the write lands in before and after 2.4.71.
 *
 * Conditions and line numbers follow modules/http2/h2_request.c at tag 2.4.70
 * (clone on line 324, guarded write on line 353). The component shows which
 * branch runs and which table is mutated; it does not model the race itself.
 */

type Gate = {
  http2: boolean;
  noBody: boolean;
  contentType: boolean;
  noContentLength: boolean;
};

type Condition = {
  id: keyof Gate;
  label: string;
  code: string;
  detail: string;
};

const CONDITIONS: Condition[] = [
  {
    id: 'http2',
    label: 'HTTP/2 negotiated',
    code: 'Protocols h2|h2c',
    detail: 'h2 or h2c is allowed for this server or virtual host',
  },
  {
    id: 'noBody',
    label: 'Stream carries no body',
    code: 'no_body',
    detail: 'mod_http2 decides no DATA frames will follow',
  },
  {
    id: 'contentType',
    label: 'Content-Type present',
    code: 'apr_table_get(req->headers, "Content-Type")',
    detail: 'the parsed request carries a content type',
  },
  {
    id: 'noContentLength',
    label: 'Content-Length absent',
    code: '!cl',
    detail: 'the request declared no length',
  },
];

export default function AssignHeadersGate() {
  const [gate, setGate] = useState<Gate>({
    http2: true,
    noBody: true,
    contentType: true,
    noContentLength: true,
  });
  const [patched, setPatched] = useState(false);

  const open = gate.http2 && gate.noBody && gate.contentType && gate.noContentLength;

  const writeTarget = patched ? 'clone' : 'shared';

  return (
    <figure className="my-8 rounded-xl border border-card-border bg-surface-100 p-5 sm:p-6">
      <figcaption className="mb-4 text-sm text-text-secondary">
        Four conditions have to hold before <span className="font-mono">assign_headers()</span>{' '}
        writes <span className="font-mono">Content-Length: 0</span>. Turn them off to see which one
        closes the path, and switch builds to see which table the write lands in.
      </figcaption>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs uppercase tracking-wide text-text-secondary">Build</span>
        <button
          type="button"
          aria-pressed={!patched}
          onClick={() => setPatched(false)}
          className={`min-h-11 rounded-md border px-3 py-2 font-mono text-xs transition-colors ${
            !patched
              ? 'border-danger/60 bg-danger-tint text-text-primary font-semibold'
              : 'border-card-border bg-bg text-text-secondary hover:border-accent hover:text-text-primary'
          }`}
        >
          2.4.55 – 2.4.70
        </button>
        <button
          type="button"
          aria-pressed={patched}
          onClick={() => setPatched(true)}
          className={`min-h-11 rounded-md border px-3 py-2 font-mono text-xs transition-colors ${
            patched
              ? 'border-success/60 bg-success-tint text-text-primary font-semibold'
              : 'border-card-border bg-bg text-text-secondary hover:border-accent hover:text-text-primary'
          }`}
        >
          2.4.71
        </button>
      </div>

      <p className="mb-2 text-xs uppercase tracking-wide text-text-secondary">The guard</p>
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        {CONDITIONS.map((c) => {
          const on = gate[c.id];
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => setGate((g) => ({ ...g, [c.id]: !g[c.id] }))}
              className={`flex min-h-11 flex-col items-start justify-center gap-0.5 rounded-md border px-3 py-2 text-left transition-colors ${
                on
                  ? 'border-accent/60 bg-bg text-text-primary'
                  : 'border-card-border bg-transparent text-text-secondary hover:border-card-border-hover'
              }`}
            >
              <span className="flex w-full items-center justify-between gap-2 text-xs font-medium">
                <span>{c.label}</span>
                <span
                  className={`font-mono text-[10px] ${on ? 'text-accent' : 'text-text-secondary'}`}
                >
                  {on ? 'ON' : 'OFF'}
                </span>
              </span>
              <span className="font-mono text-[11px] opacity-70">{c.code}</span>
            </button>
          );
        })}
      </div>

      <pre
        tabIndex={0}
        className="mb-4 overflow-x-auto rounded-md border border-card-border bg-surface-sunken p-3 text-[11px] leading-relaxed text-text-primary sm:text-xs"
      >
        <code>
          <span className="text-text-secondary">
            {'/* runs only when every condition above holds */\n'}
          </span>
          {'if (no_body && !cl && apr_table_get(req->headers, "Content-Type")) {\n  '}
          <span
            className={
              open ? 'rounded bg-danger-tint px-1 text-danger font-semibold' : 'text-text-secondary'
            }
          >
            {patched
              ? 'apr_table_setn(r->headers_in, "Content-Length", "0");'
              : 'apr_table_setn(req->headers,   "Content-Length", "0");'}
          </span>
          {'\n}'}
        </code>
      </pre>

      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className={`rounded-lg border p-3 transition-colors ${
            open && writeTarget === 'shared'
              ? 'border-danger/50 bg-danger-tint'
              : 'border-card-border bg-bg'
          }`}
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="font-mono text-xs text-text-primary">req-&gt;headers</p>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                open && writeTarget === 'shared'
                  ? 'border border-danger/45 bg-bg text-danger'
                  : 'bg-surface-200 text-text-secondary'
              }`}
            >
              {open && writeTarget === 'shared' ? 'WRITE' : 'read only'}
            </span>
          </div>
          <p className="mb-2 text-[11px] text-text-secondary">
            parsed request for this stream, held in memory owned by the connection. A stream worker
            thread writes into it without synchronization.
          </p>
          <ul className="space-y-1 font-mono text-[11px] text-text-primary">
            <li>content-type: text/plain</li>
            <li
              className={
                open && writeTarget === 'shared'
                  ? 'text-danger font-semibold'
                  : 'text-text-secondary line-through'
              }
            >
              content-length: 0
            </li>
          </ul>
        </div>

        <div
          className={`rounded-lg border p-3 transition-colors ${
            open && writeTarget === 'clone'
              ? 'border-success/50 bg-success-tint'
              : 'border-card-border bg-bg'
          }`}
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="font-mono text-xs text-text-primary">r-&gt;headers_in</p>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                open && writeTarget === 'clone'
                  ? 'border border-success/45 bg-bg text-success'
                  : 'bg-surface-200 text-text-secondary'
              }`}
            >
              {open && writeTarget === 'clone' ? 'WRITE' : 'read only'}
            </span>
          </div>
          <p className="mb-2 text-[11px] text-text-secondary">
            <span className="font-mono">apr_table_clone(r-&gt;pool, req-&gt;headers)</span>, line
            324. One copy per request, on the request&apos;s own pool.
          </p>
          <ul className="space-y-1 font-mono text-[11px] text-text-primary">
            <li>content-type: text/plain</li>
            <li
              className={
                open && writeTarget === 'clone'
                  ? 'text-success font-semibold'
                  : 'text-text-secondary line-through'
              }
            >
              content-length: 0
            </li>
          </ul>
        </div>
      </div>

      <p
        role="status"
        className={`mt-4 text-xs ${open && writeTarget === 'shared' ? 'text-danger font-semibold' : 'text-text-secondary'}`}
      >
        {!gate.http2
          ? 'HTTP/1.1 only: assign_headers() is never reached, so this vhost has nothing to patch for this bug.'
          : !open
            ? 'Path closed: this request shape never reaches the write.'
            : patched
              ? 'Path open, but the write lands in the per-request clone. Nothing writes into connection-owned memory.'
              : 'Path open: a bodyless request with a content-type has a stream worker thread writing into connection-owned memory without synchronization.'}
      </p>

      <p className="mt-3 text-[11px] text-text-secondary">
        The branch order and conditions are from <span className="font-mono">h2_request.c</span> at
        2.4.70. The cell lists are illustrative; a real table carries the whole request.
      </p>
    </figure>
  );
}
