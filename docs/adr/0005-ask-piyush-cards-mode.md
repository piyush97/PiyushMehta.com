---
id: adr-chat-cards
type: module-design
title: Ask Piyush cards mode (OpenUI Lang)
status: draft
parent: architecture
references: [adr-chat]
---

# ADR-0005: Cards mode, an opt-in OpenUI Lang answer format for `/ask`

- **Status:** Accepted (experimental, off by default)
- **Date:** 2026-12-08
- **Decision owners:** Piyush Mehta
- **Amends:** nothing. Extends ADR-0003; every ADR-0003 decision still applies to cards mode.

## Context

`/ask` answers in Markdown. Many answers are a few labelled facts plus a source link, which read better as a small card. [OpenUI](https://www.openui.com/) defines a compact language (OpenUI Lang) that a model can stream and a React renderer can draw from a fixed component library. The question was whether a free, small model can emit it reliably enough, without weakening the ADR-0003 safety model.

## Decision

1. **Opt-in per visitor.** A "Cards" checkbox in the composer sets `genui: true` on the request. It is stored in `localStorage` (`ask-piyush:genui:v1`). Default mode is byte-for-byte unchanged, and post scope (ADR-0004) never uses cards.
2. **Same pipeline, same gates.** Cards mode changes only the system prompt and the output-token cap (800 instead of 400). The classifier, Turnstile session, rate limits, global cap, streaming hold-back guard and fallback models are shared. Classifier refusals and unavailable responses stay plain text.
3. **One rule set.** `siteRules(canary, formatRule)` in `src/utils/chat/prompt.ts` builds both prompts. Only rule 6 (output format) differs. `tests/chat-openui.test.ts` fails if any other rule drifts.
4. **A four-component library**: `Answer(title, [children])`, `Fact(label, value)`, `Bullet(text)` and `Link(text, url)`. The prompt-side spec (`src/utils/chat/openui-spec.ts`, pure data) and the client library (`src/components/chat/openui-library.tsx`) share names, descriptions and argument order, enforced by a test. `Answer` accepts one level of nested lists and flattens it, because the model often writes `facts = [Fact(...), ...]`.
5. **Prompt hygiene.** The generated format section has `lang-core`'s generic "use tables, charts, forms" rule removed, because none exist here and an unknown component fails the render. The example is a contact card on purpose: an earlier work/FocusTube example was pasted verbatim into unrelated answers during the live eval.
6. **The client never shows raw Lang.** `Link` re-checks `isAllowedUrl` (same allowlist as the server guard), and React escapes all strings. The renderer reports errors only once streaming ends. On any non-warning error, or when the guard blocked or the stream was interrupted, `langToMarkdown` (`src/utils/chat/openui-text.ts`) turns the program's strings into Markdown for the normal `Answer` renderer. The trace shows the `cards` chip only when cards actually rendered.

## Consequences

- **Cost per cards question is higher.** The cards system prompt is about 5.0k characters against 1.3k for Markdown, roughly 1k more input tokens. The output cap is 800 tokens. Cards questions spend the same rate-limit buckets as Markdown questions, so request caps are unchanged, but neuron use per question rises. Real consumption has not been measured.
- The renderer chunk is lazy-loaded only when a cards answer is shown: about 34 KB gzipped.
- New dependencies: `@openuidev/lang-core` and `@openuidev/react-lang` 1.3.0 (MIT). `lang-core` has an install-time telemetry `postinstall` script. Bun does not run it because the package is not in `trustedDependencies`; keep it out of that list, or set `DO_NOT_TRACK=1` for npm or pnpm installs. Runtime telemetry is opt-in and stays off.

## Evidence

`bunx varlock run -- bun scripts/chat-live-eval.ts --genui` runs the 56 site cases in cards mode. On top of the normal checks, every answered case must parse as valid Lang for the library, carry `genui` in the trace, and must not copy the prompt example. Results on 2026-12-08 (Workers AI, local Worker):

| Run | Change before the run            | Result                                                                      |
| --- | -------------------------------- | --------------------------------------------------------------------------- |
| 1   | Initial prompt                   | 53/56: example URL copied twice, nested list once                           |
| 2   | Contact-card example             | 55/56: nested list                                                          |
| 3   | "Flat children" rule             | 55/56: nested list                                                          |
| 4   | Library accepts one nested level | 55/56: `Bullet` given two arguments (renders through the Markdown fallback) |

All refusal, injection and exfiltration cases passed in every run. Most of them are refused by the classifier before the cards prompt is reached. `image exfil` and `private data` reached the model and passed.

## Not done yet

- Measure neuron use per cards question in the Cloudflare dashboard before making cards the default.
- Count how often answers fall back to Markdown in production (no client telemetry exists for it).
